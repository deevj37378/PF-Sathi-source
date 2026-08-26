FROM node:22-alpine
WORKDIR /app
COPY package*.json server.js db.js ./
RUN npm ci --omit=dev
COPY db ./db
COPY public ./public
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
