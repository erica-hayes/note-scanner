import { Injectable } from '@angular/core';

interface PreprocessingStep {
  readonly name: string;
  run(canvas: HTMLCanvasElement): Promise<HTMLCanvasElement>;
}

@Injectable({ providedIn: 'root' })
export class ImagePreprocessingService {
  private readonly steps: PreprocessingStep[] = [
    {
      name: 'auto-rotation',
      run: async (canvas) => this.autoRotate(canvas)
    },
    {
      name: 'contrast-enhancement',
      run: async (canvas) => this.enhanceContrast(canvas)
    },
    {
      name: 'grayscale-conversion',
      run: async (canvas) => this.toGrayscale(canvas)
    },
    {
      name: 'noise-reduction',
      run: async (canvas) => this.reduceNoise(canvas)
    },
    {
      name: 'perspective-correction',
      run: async (canvas) => this.correctPerspective(canvas)
    }
  ];

  public registerStep(step: PreprocessingStep): void {
    this.steps.push(step);
  }

  /** Maximum pixel length on the longest side before sending to OCR. */
  private readonly maxOcrDimension = 2048;

  public async preprocess(imageUrl: string): Promise<string> {
    let canvas = await this.loadImageCanvas(imageUrl);

    for (const step of this.steps) {
      canvas = await step.run(canvas);
    }

    canvas = this.scaleToMaxDimension(canvas, this.maxOcrDimension);

    // JPEG at high quality is far smaller than lossless PNG for greyscale content,
    // keeping the request body well within edge-function limits (~150 KB typical).
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  private async loadImageCanvas(imageUrl: string): Promise<HTMLCanvasElement> {
    const response = await fetch(imageUrl);

    if (!response.ok) {
      throw new Error(`Failed to fetch image for preprocessing (${response.status}).`);
    }

    const imageBlob = await response.blob();
    const bitmap = await createImageBitmap(imageBlob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Failed to initialize image preprocessing canvas.');
    }

    context.drawImage(bitmap, 0, 0);
    bitmap.close();

    return canvas;
  }

  private autoRotate(canvas: HTMLCanvasElement): HTMLCanvasElement {
    if (canvas.width <= canvas.height * 1.15) {
      return canvas;
    }

    const rotated = document.createElement('canvas');
    rotated.width = canvas.height;
    rotated.height = canvas.width;

    const context = rotated.getContext('2d');

    if (!context) {
      return canvas;
    }

    context.translate(rotated.width / 2, rotated.height / 2);
    context.rotate(Math.PI / 2);
    context.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);

    return rotated;
  }

  private enhanceContrast(canvas: HTMLCanvasElement): HTMLCanvasElement {
    const context = canvas.getContext('2d');

    if (!context) {
      return canvas;
    }

    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const { data } = imageData;
    const factor = 1.25;

    for (let i = 0; i < data.length; i += 4) {
      data[i] = this.clampColor((data[i] - 128) * factor + 128);
      data[i + 1] = this.clampColor((data[i + 1] - 128) * factor + 128);
      data[i + 2] = this.clampColor((data[i + 2] - 128) * factor + 128);
    }

    context.putImageData(imageData, 0, 0);

    return canvas;
  }

  private toGrayscale(canvas: HTMLCanvasElement): HTMLCanvasElement {
    const context = canvas.getContext('2d');

    if (!context) {
      return canvas;
    }

    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const { data } = imageData;

    for (let i = 0; i < data.length; i += 4) {
      const gray = this.clampColor((data[i] * 0.3) + (data[i + 1] * 0.59) + (data[i + 2] * 0.11));
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    }

    context.putImageData(imageData, 0, 0);

    return canvas;
  }

  private reduceNoise(canvas: HTMLCanvasElement): HTMLCanvasElement {
    const context = canvas.getContext('2d');

    if (!context) {
      return canvas;
    }

    const src = context.getImageData(0, 0, canvas.width, canvas.height);
    const dst = context.createImageData(canvas.width, canvas.height);

    for (let y = 1; y < canvas.height - 1; y += 1) {
      for (let x = 1; x < canvas.width - 1; x += 1) {
        const values: number[] = [];

        for (let ky = -1; ky <= 1; ky += 1) {
          for (let kx = -1; kx <= 1; kx += 1) {
            const idx = ((y + ky) * canvas.width + (x + kx)) * 4;
            values.push(src.data[idx]);
          }
        }

        values.sort((a, b) => a - b);
        const median = values[Math.floor(values.length / 2)] ?? 0;
        const out = (y * canvas.width + x) * 4;
        dst.data[out] = median;
        dst.data[out + 1] = median;
        dst.data[out + 2] = median;
        dst.data[out + 3] = 255;
      }
    }

    context.putImageData(dst, 0, 0);

    return canvas;
  }

  private correctPerspective(canvas: HTMLCanvasElement): HTMLCanvasElement {
    // The default MVP strategy keeps image geometry untouched while exposing a pluggable hook
    // for future perspective transforms (OpenCV, homography, etc.).
    return canvas;
  }

  private scaleToMaxDimension(canvas: HTMLCanvasElement, maxDimension: number): HTMLCanvasElement {
    const { width, height } = canvas;
    if (width <= maxDimension && height <= maxDimension) {
      return canvas;
    }

    const scale = maxDimension / Math.max(width, height);
    const scaledWidth = Math.round(width * scale);
    const scaledHeight = Math.round(height * scale);

    const scaled = document.createElement('canvas');
    scaled.width = scaledWidth;
    scaled.height = scaledHeight;

    const context = scaled.getContext('2d');
    if (!context) {
      return canvas;
    }

    context.drawImage(canvas, 0, 0, scaledWidth, scaledHeight);
    return scaled;
  }

  private clampColor(value: number): number {
    if (value < 0) {
      return 0;
    }

    if (value > 255) {
      return 255;
    }

    return Math.round(value);
  }
}
