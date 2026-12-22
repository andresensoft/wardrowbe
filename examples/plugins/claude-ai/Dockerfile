FROM python:3.13-slim
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt
COPY plugin.py /plugin/plugin.py
USER 65534:65534
CMD ["python", "/plugin/plugin.py"]
