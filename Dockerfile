FROM node:22-slim

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY . .

ENV PORT=4173
ENV HOST=0.0.0.0
EXPOSE 4173

CMD ["npm", "start"]
