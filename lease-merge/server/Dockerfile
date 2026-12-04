FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 libreoffice-writer fonts-noto-core fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home --uid 10001 converter
WORKDIR /app
COPY server.py /app/server.py
USER converter
ENV HOME=/home/converter
EXPOSE 8080
CMD ["python3", "/app/server.py"]
