import { Routes } from '@angular/router';
import { authChildGuard } from './core/guards/auth.guard';
import { ShellLayoutComponent } from './core/layout/shell-layout.component';
import { LoginComponent } from './features/auth/pages/login/login.component';
import { ProfileComponent } from './features/auth/pages/profile/profile.component';
import { CaptureComponent } from './features/capture/pages/capture/capture.component';
import { NoteDetailComponent } from './features/notes/pages/detail/note-detail.component';
import { NotesDashboardComponent } from './features/notes/pages/dashboard/notes-dashboard.component';
import { SettingsComponent } from './features/settings/pages/settings/settings.component';

export const routes: Routes = [
  {
    path: 'auth/login',
    component: LoginComponent
  },
  {
    path: '',
    component: ShellLayoutComponent,
    canActivateChild: [authChildGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'notes' },
      { path: 'notes', component: NotesDashboardComponent },
      { path: 'notes/:id', component: NoteDetailComponent },
      { path: 'capture', component: CaptureComponent },
      { path: 'settings', component: SettingsComponent },
      { path: 'auth/profile', component: ProfileComponent }
    ]
  },
  {
    path: '**',
    redirectTo: 'notes'
  }
];
