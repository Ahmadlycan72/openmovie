# openmovie — تصویر تولیدی
# ساخت از ریشهٔ پروژه:  docker build -f deploy/Dockerfile -t openmovie .

FROM node:24-alpine AS base
WORKDIR /app

ENV NODE_ENV=production
ENV SERVE_STATIC=true

# نصب وابستگی‌ها فقط با package-lock
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev

# کد فرانت‌اند و بک‌اند
COPY index.html manifest.webmanifest sw.js robots.txt sitemap.xml ./
COPY assets ./assets
COPY server ./server

# داده‌ها (دیتابیس و پوسترها) در volume نگه‌داری می‌شوند
RUN mkdir -p /app/server/data/posters

EXPOSE 4000
WORKDIR /app/server

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/app.js"]
