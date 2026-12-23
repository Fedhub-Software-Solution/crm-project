# FedHub CRM API — production image for Cloud Run
FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY tsconfig.json ./
COPY src ./src

EXPOSE 8080

USER node
# Use node as PID 1 so Cloud Run can keep the instance alive and forward signals.
CMD ["node", "--import", "tsx", "src/app/server.ts"]
