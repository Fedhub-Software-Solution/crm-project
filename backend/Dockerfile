# FedHub CRM API — production image for Cloud Run
FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY tsconfig.json ./
COPY src ./src

EXPOSE 8080

USER node
CMD ["npx", "tsx", "src/app/server.ts"]
