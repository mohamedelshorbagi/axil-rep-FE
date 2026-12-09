import { Pipe, PipeTransform } from '@angular/core';

/** The first letters of the last two words of a name, for a round avatar. */
@Pipe({ name: 'initials' })
export class InitialsPipe implements PipeTransform {
  transform(name: string | null | undefined): string {
    return (name ?? '').split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase();
  }
}
