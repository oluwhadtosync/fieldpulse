# FieldPulse AI - Multi-Platform Tactical Triage Web Server
# Optimized for Google Cloud Run, Render, or Docker deployment
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY server.js ./
COPY public/ ./public/

# Google Cloud Run injects PORT automatically (defaults to 8080)
ENV PORT=8080
EXPOSE 8080

CMD ["node", "server.js"]