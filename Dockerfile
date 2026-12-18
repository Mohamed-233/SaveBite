# Builds the site, then serves it and the API from one small Python image.
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 SAVEBITE_DATA_DIR=/var/data
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py ./
COPY data/nasr_city_roads_v1.json.gz data/
COPY --from=web /web/dist web/dist
RUN mkdir -p /var/data
EXPOSE 8000
CMD python setup_admin.py --from-env && uvicorn api:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips="*"
