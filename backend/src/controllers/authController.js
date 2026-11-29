const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcrypt');
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

// 1. Fungsi untuk Login Admin
const loginAdmin = async (req, res) => {
    try {
        const { username, password } = req.body;

        // Cari user berdasarkan username di tabel 'users'
        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('username', username)
            .single();

        if (error || !user) {
            return res.status(401).json({ success: false, message: 'Username atau password salah!' });
        }

        // Cek kecocokan password dengan yang ada di database (password_hash)
        const isPasswordValid = await bcrypt.compare(password, user.password_hash);
        if (!isPasswordValid) {
            return res.status(401).json({ success: false, message: 'Username atau password salah!' });
        }

        // Jika valid, kirim respon sukses (bisa ditambahkan JWT token nantinya)
        res.status(200).json({
            success: true,
            message: 'Login berhasil!',
            data: {
                id: user.id,
                username: user.username,
                role: user.role
            }
        });

    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// 2. Fungsi untuk Mendaftarkan Akun Admin Pertama (Register / Seeder)
const registerAdmin = async (req, res) => {
    try {
        const { username, password } = req.body;

        // Enskripsi password
        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(password, saltRounds);

        // Masukkan ke database Supabase
        const { data, error } = await supabase
            .from('users')
            .insert([{ username, password_hash: hashedPassword, role: 'ADMIN' }])
            .select();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Akun admin berhasil dibuat!',
            data: data[0]
        });

    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

module.exports = { loginAdmin, registerAdmin };