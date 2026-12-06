FROM node:22-slim

WORKDIR /app

COPY package.json ./
COPY public ./public
COPY server ./server
COPY .env.example ./.env.example

RUN mkdir -p /app/data/uploads

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=7979
ENV OMNIPOST_DATA_DIR=/app/data

EXPOSE 7979

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 7979) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.mjs"]
