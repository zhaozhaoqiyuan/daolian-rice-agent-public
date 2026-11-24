from pathlib import Path
import cv2
import numpy as np
from PIL import Image

source = Path(r'D:\比赛\材料\微信图片_20261123011245_301_1255.jpg')
image = np.array(Image.open(source).convert('RGB'))
h, w = image.shape[:2]
mask = np.zeros((h, w), np.uint8)
# Limit edits to the small bottom-right text region; keep all scene objects intact.
x0, y0, x1, y1 = int(w*.897), int(h*.944), int(w*.991), int(h*.984)
gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
roi = gray[y0:y1, x0:x1]
light = cv2.inRange(roi, 155, 255)
mask[y0:y1, x0:x1] = light
mask = cv2.dilate(mask, np.ones((5,5), np.uint8), iterations=1)
result = cv2.inpaint(image, mask, 7, cv2.INPAINT_TELEA)
out = Path(__file__).resolve().parents[1] / 'public' / 'rice-watercolor-clean.png'
Image.fromarray(result).save(out)
Image.fromarray(result).save(source.parent / '稻链智服_水彩背景_去水印版.png')
print(f'Saved {w}x{h}: {out}')
