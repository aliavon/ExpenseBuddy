FROM node:22-alpine AS builder

WORKDIR /home/app

COPY package.json .
COPY yarn.lock .

RUN yarn install --frozen-lockfile

COPY . .

# no inline runtime script, so the Content-Security-Policy needs no unsafe-inline for scripts
RUN INLINE_RUNTIME_CHUNK=false yarn build

FROM nginx:alpine
COPY --from=builder /home/app/build /usr/share/nginx/html
COPY nginx/security-headers.conf nginx/proxy-headers.conf nginx/app.conf /etc/nginx/snippets/
COPY nginx.conf /etc/nginx/site-http.conf
COPY nginx.tls.conf /etc/nginx/site-tls.conf
COPY nginx/05-select-site.sh /docker-entrypoint.d/05-select-site.sh
RUN chmod +x /docker-entrypoint.d/05-select-site.sh && rm -f /etc/nginx/conf.d/default.conf

EXPOSE 80 443
# the nginx master process binds ports 80 and 443 as root; its workers run as the nginx user
# nosemgrep: dockerfile.security.missing-user.missing-user
CMD ["nginx", "-g", "daemon off;"]
