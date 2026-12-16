FROM python:3.12-slim
WORKDIR /srv/documind
COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt && useradd -m archive && mkdir /var/lib/documind && chown archive:archive /var/lib/documind
COPY app ./app
COPY static ./static
ENV DOCUMIND_DATA=/var/lib/documind
USER archive
EXPOSE 8787
CMD ["python","-m","uvicorn","app.main:app","--host","0.0.0.0","--port","8787"]
