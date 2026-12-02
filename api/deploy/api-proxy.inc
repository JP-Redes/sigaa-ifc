proxy_pass http://sigaa-api:3000;
proxy_http_version 1.1;
proxy_set_header Host $host;
# SOBRESCREVE o X-Forwarded-For com o IP real (nunca "acrescenta"): o cliente não consegue forjar o IP.
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto https;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header Connection "";
proxy_connect_timeout 5s;
# /detalhes abre todas as turmas e pode levar um tempo; a Cloudflare corta em 100 s.
proxy_read_timeout 90s;
proxy_send_timeout 30s;
proxy_hide_header X-Powered-By;
