FROM python:3.12-slim-trixie
WORKDIR /app
RUN mkdir /data && chown 10001:10001 /data
COPY *.py *.html alex.png ./
USER 10001:10001
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
CMD ["python","bot.py"]
