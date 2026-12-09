import { makeHandler } from '@/lib/bff';

const handler = makeHandler({
  portal: 'admin',
  roles: ['admin'],
  wrongPortal: () => 'This console is for Oja administrators only.',
});

export const dynamic = 'force-dynamic';
export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
