import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest();
    const role = String(req?.user?.role || '').toLowerCase().trim();

    if (!role) throw new ForbiddenException('Missing role');

    const ok = required.map((r) => r.toLowerCase()).includes(role);
    if (!ok) throw new ForbiddenException('Insufficient role');

    return true;
  }
}
