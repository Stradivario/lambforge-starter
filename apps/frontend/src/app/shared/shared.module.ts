import { Module } from '@rxdi/core';

import { AppShellComponent } from '@shared/components/app-shell';
import { DynamicFormComponent } from '@shared/components/dynamic-form';
import { SignInComponent } from '@shared/components/sign-in';

/** Registers the reusable elements every page uses. */
@Module({
  components: [AppShellComponent, SignInComponent, DynamicFormComponent],
})
export class SharedModule {}
