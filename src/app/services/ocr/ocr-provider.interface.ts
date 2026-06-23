import { OCRResult, StructuredNode, TaskItem, TextBlock } from '../../shared/models/note.models';

export interface OCRProvider {
  readonly providerName: string;
  extractText(imageUrl: string): Promise<OCRResult>;
  extractLayout(imageUrl: string): Promise<TextBlock[]>;
  detectCheckboxes(imageUrl: string): Promise<TaskItem[]>;
  detectHierarchy(imageUrl: string): Promise<StructuredNode[]>;
}
