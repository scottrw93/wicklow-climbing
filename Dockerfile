FROM node:22-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM eclipse-temurin:21-jdk AS backend
WORKDIR /app
COPY backend/src/ ./src/
RUN javac --release 17 -d classes src/GuideServer.java

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=backend /app/classes ./classes
COPY --from=frontend /app/dist ./frontend/dist
COPY backend/data/ ./backend/data/
ENV HOST=0.0.0.0 PORT=8080
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=50", "-cp", "classes", "GuideServer"]
