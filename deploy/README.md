# Déployer Plume sur un VPS

Plume tourne à côté d'autres applications : trois conteneurs (MongoDB, API, front) qui
n'écoutent que sur `127.0.0.1`, derrière le nginx déjà installé sur l'hôte. Les images sont
construites par GitHub Actions et publiées sur GHCR : le VPS ne compile rien.

```
Internet → nginx de l'hôte (443, certbot)
             └─ plume.easyinventory.fr ─┬─ /api/* → 127.0.0.1:3111 (API, + serveur MCP)
                                        └─ /*     → 127.0.0.1:3110 (front)
                                                     API → MongoDB (réseau Docker interne)
```

## Une fois pour toutes

1. **DNS** : enregistrement `A` `plume` → IP du VPS (et `AAAA` pour l'IPv6) dans la zone
   `easyinventory.fr`.
2. **OAuth App GitHub de production** (une OAuth App n'a qu'une adresse de retour) :
   Homepage `https://plume.easyinventory.fr`, callback
   `https://plume.easyinventory.fr/api/auth/github/callback`.
3. **Utilisateur de déploiement** sur le VPS, membre du groupe `docker`, avec sa propre clé :
   ```bash
   sudo adduser --disabled-password --gecos '' deploy
   sudo usermod -aG docker deploy
   ```
   Générer une paire de clés dédiée (sur ton poste), mettre la publique dans
   `/home/deploy/.ssh/authorized_keys`, la privée dans le secret GitHub `VPS_SSH_KEY`.
4. **Dossier et secrets** (en tant que `deploy`) :
   ```bash
   mkdir -p ~/plume && cd ~/plume
   nano .env   # modèle : deploy/env.production.example
   chmod 600 .env
   ```
5. **nginx** : copier `deploy/nginx/plume.conf` dans `/etc/nginx/sites-available/`, l'activer,
   vérifier et recharger, puis le certificat :
   ```bash
   sudo ln -s /etc/nginx/sites-available/plume.conf /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d plume.easyinventory.fr
   ```
6. **Activer le déploiement** : variable de dépôt `DEPLOY_ENABLED` = `true` (Settings →
   Secrets and variables → Actions → Variables). Sans elle, le workflow teste et publie les
   images mais ne touche pas au VPS.
7. **Secrets du dépôt GitHub** (Settings → Secrets and variables → Actions) : `VPS_HOST`,
   `VPS_USER` (`deploy`), `VPS_SSH_KEY`, et `VPS_PORT` si SSH n'écoute pas sur 22.
8. **Sauvegardes** : timer systemd (cron n'est pas installé sur l'image Debian d'OVH).
   `/etc/systemd/system/plume-backup.service` :
   ```ini
   [Unit]
   Description=Sauvegarde MongoDB de Plume
   After=docker.service

   [Service]
   Type=oneshot
   User=deploy
   WorkingDirectory=/home/deploy/plume
   ExecStart=/home/deploy/plume/backup.sh
   ```
   `/etc/systemd/system/plume-backup.timer` :
   ```ini
   [Unit]
   Description=Sauvegarde quotidienne de Plume

   [Timer]
   OnCalendar=*-*-* 03:30:00
   Persistent=true

   [Install]
   WantedBy=timers.target
   ```
   Puis `sudo systemctl daemon-reload && sudo systemctl enable --now plume-backup.timer`.
   Journal : `journalctl -u plume-backup`.

## À chaque push sur `main`

Le workflow `.github/workflows/ci.yml` lance typecheck, lint, tests unitaires et e2e ; s'ils
passent, il construit les images `plume-api` et `plume-web` (taguées par commit et `latest`),
copie `docker-compose.prod.yml` et `backup.sh` dans `~/plume`, puis le VPS télécharge les
images et redémarre les conteneurs (`up -d --wait`). Les données restent dans le volume
`plume_mongo-data`.

## Au quotidien

```bash
cd ~/plume
docker compose -f docker-compose.prod.yml ps        # état
docker compose -f docker-compose.prod.yml logs -f api
```

Revenir à une version précédente : `PLUME_TAG=<sha du commit> docker compose -f
docker-compose.prod.yml up -d`. Restaurer une sauvegarde :
`docker compose -f docker-compose.prod.yml exec -T mongo mongorestore --archive --gzip --drop < backups/plume-AAAA-MM-JJ.archive.gz`.

Mémoire : MongoDB est limité à 512 Mo (cache 256 Mo), l'API à 384 Mo, le front à 128 Mo.
