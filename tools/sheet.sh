#!/bin/bash
# 何枚かを1枚に並べる
python3 -c "
import cv2,sys,numpy as np
a=[cv2.imread('shots/%s.jpg'%n) for n in sys.argv[1:]]
if len(a)%2:a.append(np.zeros_like(a[0]))
cv2.imwrite('shots/sheet.jpg',np.vstack([np.hstack(a[i:i+2]) for i in range(0,len(a),2)]))" "$@"
