import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Posts',
    loadComponent: () => import('./posts/post-list').then((m) => m.PostListComponent),
  },
  {
    path: 'posts/new',
    title: 'New Post',
    canActivate: [roleGuard('USER', 'ADMIN')],
    loadComponent: () => import('./posts/post-form').then((m) => m.PostFormComponent),
  },
  {
    path: 'posts/:id',
    title: 'Post',
    loadComponent: () => import('./posts/post-detail').then((m) => m.PostDetailComponent),
  },
  {
    path: 'posts/:id/edit',
    title: 'Edit Post',
    canActivate: [roleGuard('USER', 'ADMIN')],
    loadComponent: () => import('./posts/post-form').then((m) => m.PostFormComponent),
  },
  {
    path: 'login',
    title: 'Sign in',
    loadComponent: () => import('./auth/login').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    title: 'Register',
    loadComponent: () => import('./auth/register').then((m) => m.RegisterComponent),
  },
  {
    path: 'profile',
    title: 'Profile',
    canActivate: [authGuard],
    loadComponent: () => import('./user/profile').then((m) => m.ProfileComponent),
  },
  {
    path: 'users/:id',
    title: 'User',
    loadComponent: () => import('./user/user-detail').then((m) => m.UserDetailComponent),
  },
  { path: '**', redirectTo: '' },
];
