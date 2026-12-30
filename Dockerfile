FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1     PYTHONUNBUFFERED=1     PORT=8080

RUN useradd -m -u 10001 stellar
WORKDIR /app

COPY requirements_stellar.txt ./
RUN pip install --no-cache-dir -r requirements_stellar.txt

COPY evolution_lab_stellar_app.py stellar_cloud_api.py ./
RUN chown -R stellar:stellar /app

USER stellar
EXPOSE 8080
CMD ["sh", "-c", "uvicorn stellar_cloud_api:app --host 0.0.0.0 --port ${PORT}"]
