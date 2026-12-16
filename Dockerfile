FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY original/ ./original/
COPY self-host/ ./self-host/
COPY cloud.mjs ./cloud.mjs
EXPOSE 8080
CMD ["node", "cloud.mjs"]
