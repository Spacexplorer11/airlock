# AdGuard Home with a YouTube night block already set up, and the youtube-block command.
FROM adguard/adguardhome:v1.0.3
RUN apk add --no-cache python3 tzdata
COPY AdGuardHome.yaml entrypoint.sh /opt/airlock/
COPY youtube-block /usr/local/bin/
ENTRYPOINT ["/opt/airlock/entrypoint.sh"]
CMD []
