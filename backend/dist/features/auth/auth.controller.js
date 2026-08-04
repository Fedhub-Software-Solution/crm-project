import bcrypt from 'bcryptjs';
import { query } from '../../shared/config/db';
import { signToken } from '../../shared/middleware/auth';
const publicUser = (u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    designation: u.designation,
    avatar_url: u.avatar_url,
});
export const login = async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
        res.status(400).json({ message: 'Email and password are required' });
        return;
    }
    const { rows } = await query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email.trim()]);
    const user = rows[0];
    if (!user || !user.password_hash || !bcrypt.compareSync(password, user.password_hash)) {
        res.status(401).json({ message: 'Invalid email or password' });
        return;
    }
    res.json({ token: signToken(user), user: publicUser(user) });
};
export const me = async (req, res) => {
    const { rows } = await query('SELECT id, name, email, role, designation, avatar_url FROM users WHERE id = $1', [req.user.id]);
    if (!rows[0]) {
        res.status(401).json({ message: 'User no longer exists' });
        return;
    }
    res.json(rows[0]);
};
// JWT is stateless; the client discards the token. This endpoint exists so the
// frontend has an explicit logout call (and a place to add token blacklisting later).
export const logout = async (_req, res) => {
    res.json({ message: 'Logged out' });
};
//# sourceMappingURL=auth.controller.js.map