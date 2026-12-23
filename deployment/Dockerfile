FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN npm run build
ENV PORT=3400
VOLUME ["/app/data"]
EXPOSE 3400
CMD ["node", "backend/server.js"]
