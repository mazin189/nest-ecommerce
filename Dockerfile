FROM node:26-alpine
WORKDIR /nest-ecommerce
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --include=dev
COPY . .
RUN npx prisma generate --config prisma7.config.ts
RUN npm run build
EXPOSE 3001
CMD ["npm", "run", "start:prod"]