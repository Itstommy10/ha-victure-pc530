ARG BUILD_FROM
FROM $BUILD_FROM

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       python3 python3-pip \
       gcc libc6-dev libenet-dev libenet7 \
       ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN pip3 install --no-cache-dir --break-system-packages twofish==0.3.0 \
    && python3 -c "from twofish import Twofish"

WORKDIR /app
COPY app/ /app/
RUN gcc -O2 -Wall -fPIC -shared -o /app/libvicture_enet.so /app/victure_enet.c -lenet

COPY run.sh /
RUN chmod a+x /run.sh

CMD [ "/run.sh" ]
