import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-settings',
  imports: [FormsModule],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss'
})
export class SettingsComponent {
  protected ocrProvider = 'PaddleOCR';
  protected aiProcessingEnabled = true;
  protected exportFormat = 'markdown';
}
