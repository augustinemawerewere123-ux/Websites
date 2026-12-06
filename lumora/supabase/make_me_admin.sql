-- Run AFTER you have registered on the site. Replace the email with yours.
insert into admin_users (user_id) select id from auth.users where email = 'you@example.com';
