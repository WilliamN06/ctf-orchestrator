# Build from the repo root: docker build -f backend/Dockerfile .
FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

COPY backend/pyproject.toml backend/
COPY backend/src backend/src
RUN pip install --no-cache-dir ./backend

COPY challenges challenges

ENV CTF_CHALLENGES_DIR=/app/challenges \
    CTF_DATABASE_URL=sqlite:////data/ctf.db
VOLUME /data
EXPOSE 8000

RUN useradd --create-home ctf && mkdir -p /data && chown ctf /data
USER ctf

CMD ["uvicorn", "ctf.main:app", "--host", "0.0.0.0", "--port", "8000"]
