#!/bin/sh
# Gera o arquivo com os IPs da Cloudflare para o nginx enxergar o IP real do cliente.
# Uso (na VM):  sh atualizar-cloudflare-ips.sh /caminho/do/nginx/conf.d/cloudflare-realip.inc
set -eu
[ $# -ge 1 ] || { echo "Uso: sh $0 /caminho/do/nginx/conf.d/cloudflare-realip.inc"; exit 1; }
SAIDA="$1"
TMP="$(mktemp)"
{
  echo "# Gerado em $(date -u +%F) a partir de cloudflare.com/ips. Não edite à mão."
  for lista in ips-v4 ips-v6; do
    curl -fsS "https://www.cloudflare.com/$lista" | grep -E '^[0-9a-fA-F:./]+$' | while read -r ip; do
      echo "set_real_ip_from $ip;"
    done
  done
  echo "real_ip_header CF-Connecting-IP;"
  echo "real_ip_recursive off;"
} > "$TMP"
# precisa ter pelo menos algumas faixas, senão não substitui o arquivo anterior
[ "$(grep -c '^set_real_ip_from' "$TMP")" -ge 10 ] || { echo "Lista de IPs suspeita, abortando"; rm -f "$TMP"; exit 1; }
install -m 644 "$TMP" "$SAIDA"; rm -f "$TMP"
docker exec nginx nginx -t && docker exec nginx nginx -s reload
echo "ok: $SAIDA atualizado"
