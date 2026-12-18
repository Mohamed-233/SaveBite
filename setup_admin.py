"""Run locally before first use; also resets an existing admin password."""
from getpass import getpass
import os
import sys
import auth
import database
import workflow


def main():
    database.init_db()
    auth.init_auth_db()
    workflow.init_workflow_db()
    if '--ensure' in sys.argv and auth.has_admin():
        return
    if '--from-env' in sys.argv:
        # For a server: the first admin comes from environment variables set on the host.
        if auth.has_admin():
            return
        username, password = os.environ.get('SAVEBITE_ADMIN_USER'), os.environ.get('SAVEBITE_ADMIN_PASSWORD')
        if not username or not password:
            print('No admin yet: set SAVEBITE_ADMIN_USER and SAVEBITE_ADMIN_PASSWORD to create one.')
            return
        auth.local_admin_setup(username, os.environ.get('SAVEBITE_ADMIN_NAME', 'مدير المنصة'), password)
        print('Administrator created from environment.')
        return
    print('SaveBite - local administrator setup')
    print('Use the same admin username to reset an existing administrator password.')
    username = input('Admin username (English, 3-50 characters): ').strip()
    name = input('Display name: ').strip()
    password = getpass('Password (12-128 characters, hidden): ')
    repeat = getpass('Repeat password: ')
    if password != repeat:
        raise ValueError('Passwords do not match.')
    auth.local_admin_setup(username, name, password)
    print('Administrator saved. Start SaveBite and sign in.')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError) as error:
        print('Setup failed:', error)
        raise SystemExit(1)
