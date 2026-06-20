import { describe, it, expect, vi, beforeEach } from 'vitest';

// Use vi.hoisted to declare mocks that must be available before modules are imported.
const { mockSharp, mockWebp, mockToFile } = vi.hoisted(() => {
  const toFile = vi.fn().mockResolvedValue({ size: 12345 });
  const webp = vi.fn().mockReturnValue({ toFile });
  const sharp = vi.fn().mockReturnValue({ webp });
  return { mockSharp: sharp, mockWebp: webp, mockToFile: toFile };
});

// Mock fs/promises so we don't write files during unit testing
vi.mock('fs/promises', () => {
  return {
    default: {
      mkdir: vi.fn().mockResolvedValue(undefined),
      writeFile: vi.fn().mockResolvedValue(undefined)
    }
  };
});

vi.mock('sharp', () => {
  return {
    default: mockSharp
  };
});

// Import the service after hoisting and mocking setup
import { optimizeAndSaveImage } from './image.service.js';

describe('Image Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should optimize and save image returning WebP filename and public URL', async () => {
    const dummyBuffer = Buffer.from('dummy image content');
    const originalFilename = 'test-image.png';

    const result = await optimizeAndSaveImage(dummyBuffer, originalFilename);

    // Assert returns webp formatted filename and public URL
    expect(result).toBeDefined();
    expect(result.filename).toMatch(/\.webp$/);
    expect(result.url).toMatch(/^\/uploads\/.*\.webp$/);
    expect(result.url).toBe(`/uploads/${result.filename}`);

    // Verify sharp was called correctly
    expect(mockSharp).toHaveBeenCalledWith(dummyBuffer);
    expect(mockWebp).toHaveBeenCalledWith({ quality: 80 });
    expect(mockToFile).toHaveBeenCalled();

    // Verify destination path was passed to toFile
    const callArgs = mockToFile.mock.calls[0];
    expect(callArgs[0]).toContain('public/uploads');
    expect(callArgs[0]).toContain(result.filename);
  });

  it('should handle originalFilename without extension or with path parts safely', async () => {
    const dummyBuffer = Buffer.from('dummy image content');
    const originalFilename = '../../../bad/path/name';

    const result = await optimizeAndSaveImage(dummyBuffer, originalFilename);

    expect(result.filename).toMatch(/\.webp$/);
    expect(result.filename).not.toContain('..');
    expect(result.filename).not.toContain('/');
    expect(result.url).toBe(`/uploads/${result.filename}`);
  });
});
