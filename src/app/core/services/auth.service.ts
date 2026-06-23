import { Injectable, signal } from '@angular/core';
import { Session, User } from '@supabase/supabase-js';
import { SupabaseClientService } from './supabase-client.service';

export interface AuthResult {
  errorMessage: string | null;
  requiresEmailVerification?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  public readonly session = signal<Session | null>(null);
  public readonly user = signal<User | null>(null);
  private initialized = false;

  constructor(private readonly supabaseClientService: SupabaseClientService) {}

  public async initialize(): Promise<void> {
    const client = this.supabaseClientService.getClient();
    const { data } = await client.auth.getSession();

    this.session.set(data.session ?? null);
    this.user.set(data.session?.user ?? null);

    client.auth.onAuthStateChange((_event, session) => {
      this.session.set(session ?? null);
      this.user.set(session?.user ?? null);
    });

    this.initialized = true;
  }

  public async ensureInitialized(): Promise<void> {
    if (this.initialized) {
      return;
    }

    await this.initialize();
  }

  public async signIn(email: string, password: string): Promise<AuthResult> {
    const { data, error } = await this.supabaseClientService.getClient().auth.signInWithPassword({ email, password });

    if (error) {
      return { errorMessage: error.message };
    }

    if (!data.session) {
      return {
        errorMessage: 'Sign in succeeded but no active session was returned. Please verify your email.'
      };
    }

    return { errorMessage: null };
  }

  public async signUp(email: string, password: string): Promise<AuthResult> {
    const { data, error } = await this.supabaseClientService.getClient().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin
      }
    });

    if (error) {
      return { errorMessage: error.message };
    }

    return {
      errorMessage: null,
      requiresEmailVerification: !data.session
    };
  }

  public async signOut(): Promise<void> {
    await this.supabaseClientService.getClient().auth.signOut();
  }
}
