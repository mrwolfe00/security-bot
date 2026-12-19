FROM python:3.12-slim-trixie
WORKDIR /app
RUN pip install --no-cache-dir kokoro-onnx==0.6.1
ARG MODELS=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
ADD --chmod=0444 --checksum=sha256:6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb ${MODELS}/kokoro-v1.0.int8.onnx /app/model.onnx
ADD --chmod=0444 --checksum=sha256:bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d ${MODELS}/voices-v1.0.bin /app/voices.bin
RUN pip install --no-cache-dir vosk==0.3.45
ADD --checksum=sha256:30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498 https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip /tmp/en.zip
RUN python -m zipfile -e /tmp/en.zip /app && mv vosk-model-small-en-us-0.15 recognition
ENV OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=1
RUN mkdir /data && chown 10001:10001 /data
COPY *.py *.html call.js avatar.js meeting.js meeting.css alex.png ./
USER 10001:10001
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
CMD ["python","bot.py"]
