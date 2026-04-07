#!/usr/bin/env python3
"""
================================================================================
  deploy.py — Neo-Noir Detective · Despliegue automático en EC2 con Docker
================================================================================
  Proyecto : Django (backend) + React/TS (frontend) + PostgreSQL (db)
  Stack    : docker-compose.yml en la raíz del proyecto
  Estructura esperada junto a este script:
      ./deploy.py
      ./docker-compose.yml
      ./.env                  ← copia de .env.example con tus valores reales
      ./backend/
      │   └── Dockerfile
      └── frontend/
          └── Dockerfile

  Uso rápido:
      1. Añade tus credenciales AWS al fichero .env (ver sección AWS más abajo)
      2. pip install -r requirements.txt
      3. python deploy.py

      Las credenciales se leen automáticamente desde .env al arrancar.
      Nunca las pongas en CONFIG ni las subas a git.

  Dependencias:
      pip install -r requirements.txt   (boto3, paramiko, python-dotenv)

  Permisos AWS mínimos (solo EC2):
      ec2:Describe* · ec2:RunInstances · ec2:StartInstances
      ec2:CreateSecurityGroup · ec2:AuthorizeSecurityGroupIngress
      ec2:CreateKeyPair · ec2:CreateTags
================================================================================
"""

import boto3
import paramiko
import os
import sys
import time
import socket
import logging
import subprocess
from pathlib import Path
from datetime import datetime
from botocore.exceptions import ClientError, NoCredentialsError

try:
    from dotenv import load_dotenv
except ImportError:
    print("ERROR: Falta python-dotenv. Ejecuta:  pip install -r requirements.txt")
    sys.exit(1)

# ──────────────────────────────────────────────────────────────────────────────
# CARGA DE CREDENCIALES DESDE .env
# Lee el .env de la raíz del proyecto e inyecta las variables en os.environ
# para que boto3 las encuentre automáticamente.
#
# Añade estas líneas a tu .env:
#
#   # ── AWS credentials ──────────────────────────────────
#   AWS_ACCESS_KEY_ID=ASIA...
#   AWS_SECRET_ACCESS_KEY=...
#   AWS_SESSION_TOKEN=...        # solo AWS Academy / SSO
#   AWS_DEFAULT_REGION=us-east-1
# ──────────────────────────────────────────────────────────────────────────────

_env_path = Path(".env")
if not _env_path.exists():
    print(
        "ERROR: No se encontró el fichero .env en el directorio actual.\n"
        "  Crea uno a partir de .env.example:\n"
        "    cp .env.example .env\n"
        "  y añade tus credenciales AWS:\n"
        "    AWS_ACCESS_KEY_ID=...\n"
        "    AWS_SECRET_ACCESS_KEY=...\n"
        "    AWS_SESSION_TOKEN=...   # solo AWS Academy\n"
        "    AWS_DEFAULT_REGION=us-east-1"
    )
    sys.exit(1)

# override=False → las vars ya exportadas en la terminal tienen prioridad
load_dotenv(dotenv_path=_env_path, override=False)

# ──────────────────────────────────────────────────────────────────────────────
# CONFIGURACIÓN — ajusta solo este bloque antes de ejecutar
# ──────────────────────────────────────────────────────────────────────────────

CONFIG = {
    # ── AWS ───────────────────────────────────────────────────────────────────
    # boto3 lee automáticamente AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY /
    # AWS_SESSION_TOKEN desde el entorno. Si usas un perfil named, ponlo aquí:
    "aws_profile":  None,           # ej: "mi-perfil"  |  None = usa el entorno
    "aws_region":   "us-east-1",

    # ── EC2 ───────────────────────────────────────────────────────────────────
    "instance_type":        "t3.small",             # t3.micro en Free Tier
    "ami_id":               None,                   # None → Ubuntu 22.04 LTS auto
    "key_pair_name":        "noir-detective-key",
    "local_key_path":       "./noir-detective-key.pem",  # se crea automáticamente
    "security_group_name":  "noir-detective-sg",
    "instance_name_tag":    "noir-detective-app",
    "volume_size_gb":       25,     # PostgreSQL + imágenes Docker necesitan espacio

    # ── Puertos (coinciden con docker-compose.yml) ────────────────────────────
    "ports": {
        "ssh":      22,
        "http":     80,
        "https":    443,
        "backend":  8000,   # Django runserver
        "frontend": 3000,   # React dev server
        # "postgres": 5432, # descomenta si necesitas acceso externo a la BD
    },

    # ── Rutas locales del proyecto ────────────────────────────────────────────
    # deploy.py vive en la raíz junto a docker-compose.yml
    "docker_compose_path":      "./docker-compose.yml",
    "backend_dockerfile_path":  "./backend/Dockerfile",
    "frontend_dockerfile_path": "./frontend/Dockerfile",
    # Fichero .env único en la raíz (contiene DB_PASSWORD, API keys, etc.)
    "env_file_path":            "./.env",

    # ── Ruta remota en EC2 ────────────────────────────────────────────────────
    "remote_app_dir": "/home/ubuntu/noir-detective",

    # ── Timeouts ─────────────────────────────────────────────────────────────
    "instance_boot_timeout_s":  300,
    "ssh_retry_interval_s":     15,
    "health_check_retries":     12,
    "health_check_interval_s":  10,
}

# ──────────────────────────────────────────────────────────────────────────────
# SCRIPT DE INSTALACIÓN (se ejecuta en EC2 vía SSH)
# ──────────────────────────────────────────────────────────────────────────────

REMOTE_SETUP_SCRIPT = r"""#!/usr/bin/env bash
set -euo pipefail

echo "── [1/5] Actualizando paquetes ──────────────────────────────"
sudo apt-get update -qq
sudo apt-get upgrade -y -qq

echo "── [2/5] Utilidades base ────────────────────────────────────"
sudo apt-get install -y -qq \
    ca-certificates curl gnupg lsb-release \
    git unzip htop net-tools postgresql-client

echo "── [3/5] Docker Engine ──────────────────────────────────────"
if ! command -v docker &>/dev/null; then
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
        | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    sudo chmod a+r /etc/apt/keyrings/docker.gpg
    echo \
        "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
        https://download.docker.com/linux/ubuntu \
        $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
        | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
    sudo apt-get update -qq
    sudo apt-get install -y -qq \
        docker-ce docker-ce-cli containerd.io \
        docker-buildx-plugin docker-compose-plugin
    sudo systemctl enable docker
    sudo systemctl start docker
    sudo usermod -aG docker ubuntu
    echo "✔ Docker $(docker --version)"
else
    echo "✔ Docker ya presente: $(docker --version)"
fi

echo "── [4/5] Docker Compose standalone ─────────────────────────"
if ! command -v docker-compose &>/dev/null; then
    LATEST=$(curl -s https://api.github.com/repos/docker/compose/releases/latest \
        | grep '"tag_name"' | sed -E 's/.*"([^"]+)".*/\1/')
    sudo curl -SL \
        "https://github.com/docker/compose/releases/download/${LATEST}/docker-compose-linux-x86_64" \
        -o /usr/local/bin/docker-compose
    sudo chmod +x /usr/local/bin/docker-compose
    echo "✔ docker-compose $(docker-compose --version)"
else
    echo "✔ Docker Compose ya presente: $(docker-compose --version)"
fi

echo "── [5/5] Directorio de la app ───────────────────────────────"
mkdir -p APP_DIR/backend APP_DIR/frontend
chown -R ubuntu:ubuntu APP_DIR

echo ""
echo "✔ Setup completado."
"""

# ──────────────────────────────────────────────────────────────────────────────
# LOGGING
# ──────────────────────────────────────────────────────────────────────────────

_log_file = f"deploy_{datetime.now().strftime('%Y%m%d_%H%M%S')}.log"
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%H:%M:%S",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler(_log_file),
    ],
)
log = logging.getLogger("noir-deploy")


# ══════════════════════════════════════════════════════════════════════════════
# CLASE PRINCIPAL
# ══════════════════════════════════════════════════════════════════════════════

class EC2Deployer:
    """
    Orquesta el despliegue completo de Neo-Noir Detective en AWS EC2.
    Todos los pasos son idempotentes: se puede ejecutar N veces sin
    duplicar recursos; solo reconstruye los contenedores en cada ejecución.
    """

    def __init__(self, config: dict):
        self.cfg         = config
        self.instance_id = None
        self.public_ip   = None
        self.ssh_client  = None
        self.ec2, self.ec2_r = self._init_aws()

    # ── Inicialización AWS ────────────────────────────────────────────────────

    def _init_aws(self):
        """
        Construye los clientes boto3 leyendo credenciales desde:
          1. Variables de entorno (AWS_ACCESS_KEY_ID, etc.)  ← recomendado
          2. AWS_SESSION_TOKEN si está exportado (sesiones temporales)
          3. Perfil nombrado en ~/.aws/credentials si aws_profile != None
        """
        session = boto3.Session(
            profile_name=self.cfg.get("aws_profile"),
            region_name=self.cfg["aws_region"],
        )
        try:
            client   = session.client("ec2")
            resource = session.resource("ec2")
            client.describe_availability_zones()  # prueba rápida de credenciales

            # Mostrar qué credenciales se están usando (sin revelar valores)
            key_id = os.environ.get("AWS_ACCESS_KEY_ID", "")
            log.info("✔ Credenciales AWS OK — región: %s", self.cfg["aws_region"])
            log.info("  KEY_ID  : %s****%s", key_id[:4], key_id[-4:] if len(key_id) > 8 else "")
            if os.environ.get("AWS_SESSION_TOKEN"):
                log.info("  Tipo    : sesión temporal (AWS Academy / SSO) ✔")
            else:
                log.info("  Tipo    : credenciales permanentes (cuenta estándar)")

            return client, resource

        except NoCredentialsError:
            log.error(
                "\n✘ No se encontraron credenciales AWS.\n\n"
                "  Añade estas líneas a tu .env y vuelve a ejecutar:\n\n"
                "    AWS_ACCESS_KEY_ID=ASIA...         ← o AKIA... si no es Academy\n"
                "    AWS_SECRET_ACCESS_KEY=...\n"
                "    AWS_SESSION_TOKEN=...              ← solo AWS Academy / SSO\n"
                "    AWS_DEFAULT_REGION=us-east-1\n"
            )
            sys.exit(1)
        except ClientError as e:
            log.error("✘ Error al conectar con AWS: %s", e)
            sys.exit(1)

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 1 — KEY PAIR SSH
    # ─────────────────────────────────────────────────────────────────────────

    def ensure_key_pair(self) -> str:
        """
        Crea el Key Pair en AWS y guarda la clave privada .pem en disco.
        Si ya existe en AWS verifica que el .pem local también esté presente.
        """
        kp_name   = self.cfg["key_pair_name"]
        local_key = Path(self.cfg["local_key_path"])

        try:
            self.ec2.describe_key_pairs(KeyNames=[kp_name])
            log.info("✔ Key Pair '%s' ya existe en AWS.", kp_name)
            if not local_key.exists():
                log.error(
                    "\n✘ El Key Pair '%s' existe en AWS pero falta '%s' localmente.\n"
                    "  Opciones:\n"
                    "    1. Recupera el .pem original\n"
                    "    2. Borra el Key Pair en la consola AWS y vuelve a ejecutar\n"
                    "    3. Cambia 'key_pair_name' en CONFIG por un nombre nuevo",
                    kp_name, local_key,
                )
                sys.exit(1)
            return kp_name

        except ClientError as e:
            if e.response["Error"]["Code"] != "InvalidKeyPair.NotFound":
                raise

        log.info("→ Creando Key Pair '%s'...", kp_name)
        resp = self.ec2.create_key_pair(KeyName=kp_name)
        local_key.write_text(resp["KeyMaterial"])
        local_key.chmod(0o600)
        log.info("✔ Clave privada guardada en '%s' (chmod 600)", local_key)
        return kp_name

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 2 — SECURITY GROUP
    # ─────────────────────────────────────────────────────────────────────────

    def ensure_security_group(self) -> str:
        """Crea o reutiliza el Security Group y garantiza que las reglas estén completas."""
        sg_name = self.cfg["security_group_name"]

        resp = self.ec2.describe_security_groups(
            Filters=[{"Name": "group-name", "Values": [sg_name]}]
        )
        if resp["SecurityGroups"]:
            sg_id = resp["SecurityGroups"][0]["GroupId"]
            log.info("✔ Security Group '%s' (%s) ya existe.", sg_name, sg_id)
        else:
            log.info("→ Creando Security Group '%s'...", sg_name)
            sg = self.ec2.create_security_group(
                GroupName=sg_name,
                Description="noir-detective - gestionado por deploy.py",
            )
            sg_id = sg["GroupId"]
            self.ec2.create_tags(
                Resources=[sg_id],
                Tags=[
                    {"Key": "Name",      "Value": sg_name},
                    {"Key": "Project",   "Value": "noir-detective"},
                    {"Key": "ManagedBy", "Value": "deploy.py"},
                ],
            )
            log.info("✔ Security Group creado: %s", sg_id)

        self._sync_sg_rules(sg_id)
        return sg_id

    def _sync_sg_rules(self, sg_id: str):
        """Añade las reglas de entrada que falten (nunca duplica las existentes)."""
        ports = self.cfg["ports"]
        required = [
            (ports["ssh"],      "SSH"),
            (ports["http"],     "HTTP"),
            (ports["https"],    "HTTPS"),
            (ports["backend"],  "Django backend"),
            (ports["frontend"], "React frontend"),
        ]

        sg_info  = self.ec2.describe_security_groups(GroupIds=[sg_id])
        existing = {
            p["FromPort"]
            for p in sg_info["SecurityGroups"][0].get("IpPermissions", [])
            if "FromPort" in p
        }

        new_rules = [
            {
                "IpProtocol": "tcp",
                "FromPort":   port,
                "ToPort":     port,
                "IpRanges":   [{"CidrIp": "0.0.0.0/0", "Description": desc}],
                "Ipv6Ranges": [{"CidrIpv6": "::/0"}],
            }
            for port, desc in required
            if port not in existing
        ]

        if new_rules:
            self.ec2.authorize_security_group_ingress(
                GroupId=sg_id, IpPermissions=new_rules
            )
            log.info("✔ Reglas añadidas al SG: %s",
                     ", ".join(str(r["FromPort"]) for r in new_rules))
        else:
            log.info("✔ Reglas del Security Group ya estaban completas.")

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 3 — AMI
    # ─────────────────────────────────────────────────────────────────────────

    def resolve_ami(self) -> str:
        """Devuelve la AMI configurada o busca la última Ubuntu 22.04 LTS de Canonical."""
        if self.cfg.get("ami_id"):
            log.info("✔ AMI configurada: %s", self.cfg["ami_id"])
            return self.cfg["ami_id"]

        log.info("→ Buscando AMI Ubuntu 22.04 LTS en %s...", self.cfg["aws_region"])
        resp = self.ec2.describe_images(
            Owners=["099720109477"],  # Canonical
            Filters=[
                {"Name": "name",               "Values": ["ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server-*"]},
                {"Name": "architecture",        "Values": ["x86_64"]},
                {"Name": "root-device-type",    "Values": ["ebs"]},
                {"Name": "virtualization-type", "Values": ["hvm"]},
                {"Name": "state",               "Values": ["available"]},
            ],
        )
        images = sorted(resp["Images"], key=lambda x: x["CreationDate"], reverse=True)
        if not images:
            log.error("✘ No se encontró AMI Ubuntu 22.04 en '%s'.", self.cfg["aws_region"])
            sys.exit(1)
        ami_id = images[0]["ImageId"]
        log.info("✔ AMI: %s  (%s)", ami_id, images[0]["Name"])
        return ami_id

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 4 — INSTANCIA EC2
    # ─────────────────────────────────────────────────────────────────────────

    def ensure_instance(self, sg_id: str, kp_name: str) -> tuple[str, str]:
        """
        Reutiliza instancia existente (running/stopped) o lanza una nueva.
        Devuelve (instance_id, public_ip).
        """
        tag_name = self.cfg["instance_name_tag"]

        resp = self.ec2.describe_instances(
            Filters=[
                {"Name": "tag:Name",            "Values": [tag_name]},
                {"Name": "instance-state-name", "Values": ["running", "stopped", "pending"]},
            ]
        )
        instances = [i for r in resp["Reservations"] for i in r["Instances"]]

        if instances:
            inst  = instances[0]
            iid   = inst["InstanceId"]
            state = inst["State"]["Name"]
            log.info("✔ Instancia existente: %s (estado: %s)", iid, state)
            if state == "stopped":
                log.info("→ Iniciando instancia detenida %s...", iid)
                self.ec2.start_instances(InstanceIds=[iid])
        else:
            ami_id = self.resolve_ami()
            log.info("→ Lanzando instancia %s...", self.cfg["instance_type"])
            resp = self.ec2.run_instances(
                ImageId=ami_id,
                InstanceType=self.cfg["instance_type"],
                KeyName=kp_name,
                SecurityGroupIds=[sg_id],
                MinCount=1,
                MaxCount=1,
                BlockDeviceMappings=[{
                    "DeviceName": "/dev/sda1",
                    "Ebs": {
                        "VolumeSize":          self.cfg["volume_size_gb"],
                        "VolumeType":          "gp3",
                        "DeleteOnTermination": True,
                    },
                }],
                TagSpecifications=[{
                    "ResourceType": "instance",
                    "Tags": [
                        {"Key": "Name",      "Value": tag_name},
                        {"Key": "Project",   "Value": "noir-detective"},
                        {"Key": "ManagedBy", "Value": "deploy.py"},
                    ],
                }],
            )
            iid = resp["Instances"][0]["InstanceId"]
            log.info("✔ Instancia creada: %s", iid)

        ip = self._wait_running(iid)
        return iid, ip

    def _wait_running(self, iid: str) -> str:
        log.info("⏳ Esperando estado running para %s...", iid)
        waiter = self.ec2.get_waiter("instance_running")
        waiter.wait(InstanceIds=[iid], WaiterConfig={"Delay": 10, "MaxAttempts": 30})
        resp = self.ec2.describe_instances(InstanceIds=[iid])
        ip   = resp["Reservations"][0]["Instances"][0].get("PublicIpAddress")
        if not ip:
            log.error("✘ La instancia no tiene IP pública. Verifica que la subred tiene 'Auto-assign public IP'.")
            sys.exit(1)
        log.info("✔ Instancia running — IP: %s", ip)
        return ip

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 5 — CONEXIÓN SSH
    # ─────────────────────────────────────────────────────────────────────────

    def connect_ssh(self, ip: str):
        """Abre conexión SSH con reintentos hasta que el sistema operativo arranque."""
        local_key = self.cfg["local_key_path"]
        timeout   = self.cfg["instance_boot_timeout_s"]
        interval  = self.cfg["ssh_retry_interval_s"]
        deadline  = time.time() + timeout

        log.info("⏳ Conectando SSH a %s (timeout %ss)...", ip, timeout)
        pkey   = paramiko.RSAKey.from_private_key_file(local_key)
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

        while time.time() < deadline:
            try:
                client.connect(
                    hostname=ip, username="ubuntu", pkey=pkey,
                    timeout=10, banner_timeout=30,
                )
                log.info("✔ Conexión SSH establecida.")
                self.ssh_client = client
                return
            except Exception:
                log.info("  SSH no disponible aún, reintentando en %ss...", interval)
                time.sleep(interval)

        log.error("✘ No se pudo conectar por SSH tras %ss.", timeout)
        sys.exit(1)

    # ── Helpers SSH / SFTP ────────────────────────────────────────────────────

    def _run(self, cmd: str, desc: str = "", raise_on_error: bool = True) -> str:
        """Ejecuta comando remoto. Devuelve stdout."""
        if desc:
            log.info("  ▶ %s", desc)
        _, stdout, stderr = self.ssh_client.exec_command(cmd, timeout=900)
        code = stdout.channel.recv_exit_status()
        out  = stdout.read().decode("utf-8", errors="replace").strip()
        err  = stderr.read().decode("utf-8", errors="replace").strip()
        if code != 0:
            msg = f"Exit {code}: {cmd}\n{err}"
            if raise_on_error:
                raise RuntimeError(msg)
            log.warning("⚠  %s", msg)
        return out

    def _put_file(self, local: str, remote: str):
        """Sube fichero local → remoto vía SFTP."""
        sftp = self.ssh_client.open_sftp()
        try:
            self._run(f"mkdir -p {Path(remote).parent}", raise_on_error=False)
            sftp.put(local, remote)
            log.info("  ↑ %s  →  %s", local, remote)
        finally:
            sftp.close()

    def _put_string(self, content: str, remote: str):
        """Escribe string directamente en fichero remoto."""
        sftp = self.ssh_client.open_sftp()
        try:
            self._run(f"mkdir -p {Path(remote).parent}", raise_on_error=False)
            with sftp.open(remote, "w") as f:
                f.write(content)
            log.info("  ✎ Creado: %s", remote)
        finally:
            sftp.close()

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 6 — INSTALAR DOCKER
    # ─────────────────────────────────────────────────────────────────────────

    def setup_docker(self):
        """Instala Docker + Docker Compose en la instancia si no están presentes."""
        log.info("── Configurando Docker ──────────────────────────────────────")
        script = REMOTE_SETUP_SCRIPT.replace("APP_DIR", self.cfg["remote_app_dir"])
        self._put_string(script, "/tmp/setup_docker.sh")
        self._run(
            "chmod +x /tmp/setup_docker.sh && sudo /tmp/setup_docker.sh",
            desc="Ejecutando script de instalación...",
        )
        log.info("✔ %s", self._run("docker --version",         raise_on_error=False))
        log.info("✔ %s", self._run("docker-compose --version", raise_on_error=False))

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 7 — SUBIR ARCHIVOS DE CONFIGURACIÓN
    # ─────────────────────────────────────────────────────────────────────────

    def upload_config_files(self):
        """
        Sube a EC2:
          • docker-compose.yml  (desde la raíz del proyecto)
          • backend/Dockerfile
          • frontend/Dockerfile
          • .env  (variables: DB_PASSWORD, DJANGO_SECRET_KEY, GEMINI_API_KEY, etc.)

        Luego parchea el docker-compose.yml remoto con la IP pública de EC2
        para que ALLOWED_HOSTS, CORS y REACT_APP_API_URL funcionen correctamente.
        """
        log.info("── Subiendo archivos de configuración ───────────────────────")
        app = self.cfg["remote_app_dir"]

        # ── docker-compose.yml ────────────────────────────────────────────────
        dc = self.cfg["docker_compose_path"]
        if not Path(dc).exists():
            log.error("✘ No se encontró '%s'. Es obligatorio.", dc)
            sys.exit(1)
        self._put_file(dc, f"{app}/docker-compose.yml")

        # ── backend/Dockerfile ────────────────────────────────────────────────
        bdf = self.cfg["backend_dockerfile_path"]
        if not Path(bdf).exists():
            log.error("✘ No se encontró '%s'. Ejecuta deploy.py desde la raíz del proyecto.", bdf)
            sys.exit(1)
        self._put_file(bdf, f"{app}/backend/Dockerfile")

        # ── frontend/Dockerfile ───────────────────────────────────────────────
        fdf = self.cfg["frontend_dockerfile_path"]
        if not Path(fdf).exists():
            log.error("✘ No se encontró '%s'.", fdf)
            sys.exit(1)
        self._put_file(fdf, f"{app}/frontend/Dockerfile")

        # ── .env ──────────────────────────────────────────────────────────────
        env_path = self.cfg["env_file_path"]
        if Path(env_path).exists():
            self._put_file(env_path, f"{app}/.env")
            log.info("  ✔ .env subido correctamente.")
        else:
            log.warning(
                "\n  ⚠ No se encontró '%s'.\n"
                "  Crea el fichero a partir de .env.example:\n\n"
                "    cp .env.example .env\n"
                "    # Edita .env y rellena:\n"
                "    #   DB_PASSWORD=tu_password_seguro\n"
                "    #   DJANGO_SECRET_KEY=clave-larga-y-aleatoria\n"
                "    #   GEMINI_API_KEY=AIzaSy...\n"
                "    #   HF_API_KEY=hf_...\n\n"
                "  Se usarán los valores por defecto del docker-compose.yml.\n",
                env_path,
            )
            # .env mínimo para no bloquear el arranque
            minimal_env = (
                "DB_PASSWORD=noir_secret_2157\n"
                "DJANGO_SECRET_KEY=noir-secret-key-CAMBIA-EN-PRODUCCION\n"
                "DEBUG=True\n"
                "GEMINI_API_KEY=\n"
                "HF_API_KEY=\n"
            )
            self._put_string(minimal_env, f"{app}/.env")

        # ── Parchear docker-compose.yml con la IP pública de EC2 ──────────────
        # Sin este paso, ALLOWED_HOSTS rechazaría peticiones desde la IP de EC2
        # y REACT_APP_API_URL apuntaría a localhost en vez de a EC2.
        log.info("  → Actualizando docker-compose.yml con IP %s...", self.public_ip)

        patches = [
            # ALLOWED_HOSTS: añadir IP de EC2
            (
                "s|ALLOWED_HOSTS=localhost,127.0.0.1,backend|"
                f"ALLOWED_HOSTS=localhost,127.0.0.1,backend,{self.public_ip}|"
            ),
            # CORS: añadir origen del frontend en EC2
            (
                "s|CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000|"
                f"CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,"
                f"http://{self.public_ip}:3000|"
            ),
            # REACT_APP_API_URL: apuntar al backend en EC2
            (
                "s|REACT_APP_API_URL=http://localhost:8000|"
                f"REACT_APP_API_URL=http://{self.public_ip}:8000|"
            ),
        ]
        for patch in patches:
            self._run(
                f"sed -i '{patch}' {app}/docker-compose.yml",
                raise_on_error=False,
            )

        log.info("  ✔ docker-compose.yml actualizado con la IP de EC2.")

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 8 — SUBIR CÓDIGO FUENTE
    # ─────────────────────────────────────────────────────────────────────────

    def upload_source_code(self):
        """
        Sube el código fuente de backend/ y frontend/ a la instancia usando tar.
        El docker-compose.yml monta estos directorios como volúmenes:
          ./backend:/app          (Django ve los cambios en tiempo real)
          ./frontend/src:/app/src (React ve los cambios en tiempo real)
        Por eso el código debe estar presente en la instancia EC2.

        Excluye: node_modules, __pycache__, .git, archivos .pyc y .env locales.
        """
        log.info("── Subiendo código fuente ───────────────────────────────────")
        app = self.cfg["remote_app_dir"]

        for folder in ["backend", "frontend"]:
            local_folder = Path(f"./{folder}")
            if not local_folder.exists():
                log.warning("  ⚠ Carpeta './%s' no encontrada — saltando.", folder)
                continue

            tar_path = f"/tmp/{folder}_src.tar.gz"
            log.info("  → Comprimiendo './%s'...", folder)

            result = subprocess.run(
                [
                    "tar", "-czf", tar_path,
                    "--exclude=node_modules",
                    "--exclude=__pycache__",
                    "--exclude=.git",
                    "--exclude=*.pyc",
                    "--exclude=.env",
                    "--exclude=*.sqlite3",
                    "-C", ".",
                    folder,
                ],
                capture_output=True,
            )
            if result.returncode != 0:
                log.warning("  ⚠ Error al comprimir '%s': %s", folder, result.stderr.decode())
                continue

            self._put_file(tar_path, f"/tmp/{folder}_src.tar.gz")
            self._run(
                f"tar -xzf /tmp/{folder}_src.tar.gz -C {app}/",
                desc=f"Extrayendo {folder} en la instancia...",
            )
            log.info("  ✔ Código de '%s' subido.", folder)
            Path(tar_path).unlink(missing_ok=True)  # limpiar tar local temporal

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 9 — BUILD Y DESPLIEGUE
    # ─────────────────────────────────────────────────────────────────────────

    def deploy_containers(self):
        """
        Construye las imágenes y levanta los 3 servicios:
          • db        — PostgreSQL 15-alpine
          • backend   — Django (migrate + runserver)
          • frontend  — React (npm start)
        Espera a que PostgreSQL reporte healthy antes de continuar.
        """
        log.info("── Build y despliegue de contenedores ───────────────────────")
        app = self.cfg["remote_app_dir"]

        # Detener ejecución previa de forma limpia (idempotente)
        self._run(
            f"cd {app} && sudo docker-compose down --remove-orphans 2>/dev/null || true",
            desc="Deteniendo contenedores previos...",
            raise_on_error=False,
        )

        # Build de todas las imágenes
        log.info("  ⏳ Construyendo imágenes Docker (puede tardar 5-10 min la primera vez)...")
        self._run(
            f"cd {app} && sudo docker-compose build --no-cache 2>&1 | tail -40",
            desc="docker-compose build...",
        )

        # Levantar en modo detached
        self._run(
            f"cd {app} && sudo docker-compose up -d",
            desc="docker-compose up -d...",
        )

        # Esperar healthcheck de PostgreSQL (Django migrate depende de él)
        log.info("  ⏳ Esperando que PostgreSQL esté healthy...")
        for attempt in range(18):  # máximo 3 minutos
            status = self._run(
                f"cd {app} && sudo docker-compose ps db 2>/dev/null | grep healthy || true",
                raise_on_error=False,
            )
            if "healthy" in status:
                log.info("  ✔ PostgreSQL listo.")
                break
            log.info("  [%s/18] Esperando BD...", attempt + 1)
            time.sleep(10)
        else:
            log.warning("  ⚠ PostgreSQL no reportó 'healthy' — continuando de todas formas.")

        log.info("✔ Contenedores levantados correctamente.")

    # ─────────────────────────────────────────────────────────────────────────
    # PASO 10 — VERIFICACIÓN
    # ─────────────────────────────────────────────────────────────────────────

    def verify(self) -> bool:
        """Muestra el estado de contenedores y comprueba conectividad TCP."""
        log.info("── Verificación del despliegue ──────────────────────────────")
        app = self.cfg["remote_app_dir"]

        ps = self._run(f"cd {app} && sudo docker-compose ps", desc="Estado de contenedores...")
        log.info("\n%s\n", ps)

        checks = [
            (self.cfg["ports"]["backend"],  "Django backend"),
            (self.cfg["ports"]["frontend"], "React frontend"),
        ]
        all_ok = True
        for port, name in checks:
            ok       = self._tcp_check(self.public_ip, port, name)
            all_ok   = all_ok and ok

        return all_ok

    def _tcp_check(self, host: str, port: int, name: str) -> bool:
        retries  = self.cfg["health_check_retries"]
        interval = self.cfg["health_check_interval_s"]
        for i in range(1, retries + 1):
            try:
                with socket.create_connection((host, port), timeout=5):
                    log.info("  ✔ [%s] Puerto %s accesible.", name, port)
                    return True
            except OSError:
                log.info("  [%s] Puerto %s no disponible (intento %s/%s)...", name, port, i, retries)
                time.sleep(interval)
        log.warning("  ⚠ [%s] Puerto %s no respondió.", name, port)
        return False

    # ─────────────────────────────────────────────────────────────────────────
    # CIERRE
    # ─────────────────────────────────────────────────────────────────────────

    def close(self):
        if self.ssh_client:
            self.ssh_client.close()

    # ─────────────────────────────────────────────────────────────────────────
    # ORQUESTADOR PRINCIPAL
    # ─────────────────────────────────────────────────────────────────────────

    def run(self):
        t0 = time.time()
        log.info("═" * 65)
        log.info("  NEO-NOIR DETECTIVE — DESPLIEGUE EN AWS EC2")
        log.info("  %s", datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
        log.info("═" * 65)

        try:
            log.info("\n[1/9] Key Pair SSH")
            kp = self.ensure_key_pair()

            log.info("\n[2/9] Security Group")
            sg = self.ensure_security_group()

            log.info("\n[3/9] Instancia EC2")
            self.instance_id, self.public_ip = self.ensure_instance(sg, kp)

            log.info("\n[4/9] Conexión SSH")
            self.connect_ssh(self.public_ip)

            log.info("\n[5/9] Instalar Docker en la instancia")
            self.setup_docker()

            log.info("\n[6/9] Subir archivos de configuración")
            self.upload_config_files()

            log.info("\n[7/9] Subir código fuente (backend + frontend)")
            self.upload_source_code()

            log.info("\n[8/9] Build y despliegue de contenedores")
            self.deploy_containers()

            log.info("\n[9/9] Verificación")
            ok = self.verify()

            elapsed = int(time.time() - t0)
            log.info("\n%s", "═" * 65)
            log.info(
                "  %s  ·  %ss",
                "✔ DESPLIEGUE COMPLETADO" if ok else "⚠ COMPLETADO CON AVISOS",
                elapsed,
            )
            log.info("═" * 65)
            log.info("")
            log.info("  🌐  Aplicación:")
            log.info("       Frontend  →  http://%s:%s", self.public_ip, self.cfg["ports"]["frontend"])
            log.info("       Backend   →  http://%s:%s", self.public_ip, self.cfg["ports"]["backend"])
            log.info("       Admin     →  http://%s:%s/admin/", self.public_ip, self.cfg["ports"]["backend"])
            log.info("")
            log.info("  🔑  SSH a la instancia:")
            log.info("       ssh -i %s ubuntu@%s", self.cfg["local_key_path"], self.public_ip)
            log.info("")
            log.info("  📋  Logs en tiempo real:")
            log.info(
                "       ssh -i %s ubuntu@%s 'cd %s && sudo docker-compose logs -f'",
                self.cfg["local_key_path"], self.public_ip, self.cfg["remote_app_dir"],
            )
            log.info("")
            log.info("  📄  Log de este despliegue: %s", _log_file)
            log.info("═" * 65)

        except KeyboardInterrupt:
            log.warning("\n⚠ Despliegue cancelado por el usuario.")
            sys.exit(130)
        except Exception as e:
            log.error("\n✘ Error fatal: %s", e, exc_info=True)
            sys.exit(1)
        finally:
            self.close()


# ══════════════════════════════════════════════════════════════════════════════
# PUNTO DE ENTRADA
# ══════════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    EC2Deployer(CONFIG).run()