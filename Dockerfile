FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY src ./src
COPY public ./public
COPY addon/run.sh /run.sh

RUN chmod +x /run.sh && mkdir -p /app/data && chown -R node:node /app

ENV PORT=8787
EXPOSE 8787
VOLUME ["/app/data"]

CMD ["/run.sh"]
