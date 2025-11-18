# Running Minikube on D: Drive (or Custom Location)

Guide for running Minikube on a different drive when C: drive has limited space.

## Problem

Minikube by default stores all data in:
- **Windows**: `C:\Users\<username>\.minikube` (~40GB)
- **Linux/macOS**: `~/.minikube` (~40GB)

If C: drive lacks space, you can relocate to D: or any drive.

---

## Solution

### Option 1: Environment Variable (Recommended)

Set `MINIKUBE_HOME` before running setup:

#### Windows PowerShell

```powershell
# Temporary (current session only)
$env:MINIKUBE_HOME = "D:\.minikube"
.\scripts\minikube-setup.ps1

# Permanent (all sessions)
[System.Environment]::SetEnvironmentVariable('MINIKUBE_HOME', 'D:\.minikube', [System.EnvironmentVariableTarget]::User)
.\scripts\minikube-setup.ps1
```

#### Windows CMD

```cmd
# Temporary
set MINIKUBE_HOME=D:\.minikube
scripts\minikube-setup.ps1

# Permanent
setx MINIKUBE_HOME "D:\.minikube"
```

#### Linux/macOS

```bash
# Temporary
export MINIKUBE_HOME=/mnt/d/.minikube
./scripts/minikube-setup.sh

# Permanent (add to ~/.bashrc or ~/.zshrc)
echo 'export MINIKUBE_HOME=/mnt/d/.minikube' >> ~/.bashrc
source ~/.bashrc
./scripts/minikube-setup.sh
```

---

### Option 2: Default to D: Drive

Our scripts default to `D:\.minikube` on Windows if `MINIKUBE_HOME` is not set.

Just run:
```powershell
.\scripts\minikube-setup.ps1
```

The script automatically:
1. Creates `D:\.minikube` if it doesn't exist
2. Sets `MINIKUBE_HOME` environment variable
3. Stores all Minikube data on D: drive

---

### Option 3: Docker Desktop Data Location

If using Docker Desktop driver, also move Docker data:

#### Windows

1. Open Docker Desktop settings
2. Go to **Resources** → **Advanced**
3. Change **Disk image location** to `D:\Docker`
4. Apply & Restart

Or via command line:
```powershell
# Stop Docker Desktop
Stop-Process -Name "Docker Desktop" -Force

# Move Docker data
Move-Item "C:\ProgramData\DockerDesktop" "D:\DockerDesktop"
Move-Item "C:\Users\$env:USERNAME\.docker" "D:\.docker"

# Create symlinks
New-Item -ItemType SymbolicLink -Path "C:\ProgramData\DockerDesktop" -Target "D:\DockerDesktop"
New-Item -ItemType SymbolicLink -Path "C:\Users\$env:USERNAME\.docker" -Target "D:\.docker"

# Restart Docker Desktop
```

---

## Verification

### Check Minikube Location

```powershell
# Windows
minikube status
Get-ChildItem D:\.minikube

# Linux/macOS
minikube status
ls -la /mnt/d/.minikube
```

### Check Disk Usage

```powershell
# Windows - Check D: drive space
Get-PSDrive D

# Linux/macOS
df -h /mnt/d
```

### View Current MINIKUBE_HOME

```powershell
# Windows PowerShell
$env:MINIKUBE_HOME

# Windows CMD
echo %MINIKUBE_HOME%

# Linux/macOS
echo $MINIKUBE_HOME
```

---

## Storage Breakdown

Typical Minikube installation uses:

| Component | Size | Location |
|-----------|------|----------|
| **Minikube VM/Container** | 20-30GB | `$MINIKUBE_HOME/machines/` |
| **ISO Images** | 300-500MB | `$MINIKUBE_HOME/cache/iso/` |
| **Docker Images** | 5-10GB | `$MINIKUBE_HOME/cache/images/` |
| **kubectl Config** | <1MB | `~/.kube/config` |
| **Certificates** | <1MB | `$MINIKUBE_HOME/certs/` |
| **Logs** | 10-100MB | `$MINIKUBE_HOME/logs/` |
| **Total** | **~40GB** | |

---

## Cleanup

### Delete Minikube Cluster (Keep Installation)

```bash
minikube delete
```

This removes VM/containers but keeps cached images (~5GB saved).

### Complete Cleanup

```powershell
# Windows
minikube delete --all --purge
Remove-Item -Recurse -Force D:\.minikube

# Linux/macOS
minikube delete --all --purge
rm -rf /mnt/d/.minikube
```

---

## Troubleshooting

### Minikube Not Recognizing MINIKUBE_HOME

```powershell
# Verify it's set
$env:MINIKUBE_HOME

# If empty, set it
$env:MINIKUBE_HOME = "D:\.minikube"

# Then start Minikube
minikube start
```

### Permission Issues on D: Drive

```powershell
# Grant full permissions to current user
$acl = Get-Acl "D:\.minikube"
$permission = "$env:USERNAME","FullControl","ContainerInherit,ObjectInherit","None","Allow"
$accessRule = New-Object System.Security.AccessControl.FileSystemAccessRule $permission
$acl.SetAccessRule($accessRule)
Set-Acl "D:\.minikube" $acl
```

### Docker Can't Access D: Drive

Docker Desktop may need permission:

1. Open Docker Desktop settings
2. **Resources** → **File Sharing**
3. Add `D:\` to shared drives
4. Apply & Restart

### Minikube Already Running on C:

```bash
# Stop and delete existing cluster
minikube stop
minikube delete

# Move data
Move-Item C:\Users\$env:USERNAME\.minikube D:\.minikube

# Set new location
$env:MINIKUBE_HOME = "D:\.minikube"

# Start fresh
.\scripts\minikube-setup.ps1
```

---

## Alternative: Reduce Minikube Size

If you must stay on C: drive, reduce resource usage:

```powershell
# Smaller cluster (4GB RAM, 20GB disk)
$env:MINIKUBE_CPUS = 4
$env:MINIKUBE_MEMORY = 4096
$env:MINIKUBE_DISK = "20g"
.\scripts\minikube-setup.ps1
```

**Trade-offs:**
- ❌ May not run all services
- ❌ Slower performance
- ✅ Uses only ~20GB

---

## Best Practices

1. **Use D: for Minikube only** - Keep project files on I: (faster SSD)
2. **Regularly clean Docker images**:
   ```bash
   eval $(minikube docker-env)
   docker system prune -a --volumes
   ```
3. **Monitor disk usage**:
   ```bash
   minikube ssh -- df -h
   ```
4. **Stop cluster when not in use**:
   ```bash
   minikube stop  # Saves RAM, preserves disk
   ```

---

## Quick Reference

| Task | Command |
|------|---------|
| **Set D: drive** | `$env:MINIKUBE_HOME = "D:\.minikube"` |
| **Check location** | `$env:MINIKUBE_HOME` |
| **View disk usage** | `Get-PSDrive D` |
| **Clean up** | `minikube delete --all --purge` |
| **Reduce size** | `$env:MINIKUBE_DISK = "20g"` |

---

## See Also

- [LOCAL_KUBERNETES_SETUP.md](LOCAL_KUBERNETES_SETUP.md) - Main setup guide
- [Minikube Docs - Persistent Configuration](https://minikube.sigs.k8s.io/docs/handbook/config/)
- [Docker Desktop - Change Data Location](https://docs.docker.com/desktop/settings/windows/)
