# Template email "Confirm signup" (kode 6 angka)

Tempel di Supabase → **Authentication → Emails → Templates → Confirm signup**.

Cek juga di **Authentication → Sign In / Providers → Email**:
- **Email OTP Length** = 6
- **Email OTP Expiration** = 3600 detik (1 jam)

## Subject

```
{{ .Token }} adalah kode verifikasi ARAH kamu
```

Kodenya ada di subject supaya langsung terlihat di notifikasi HP tanpa membuka email.

## Body (HTML)

```html
<div style="font-family: Arial, Helvetica, sans-serif; max-width: 420px; margin: 0 auto; padding: 24px; color: #0f172a;">
  <p style="font-size: 20px; font-weight: bold; letter-spacing: 4px; color: #0056a3; margin: 0 0 24px;">ARAH</p>
  <p style="font-size: 14px; margin: 0 0 8px;">Halo,</p>
  <p style="font-size: 14px; line-height: 1.6; margin: 0 0 20px;">Masukkan kode ini di ARAH untuk menyelesaikan pendaftaran:</p>
  <p style="font-size: 32px; font-weight: bold; letter-spacing: 10px; text-align: center; background: #f0f4ff; color: #0056a3; border-radius: 12px; padding: 16px 0; margin: 0 0 20px;">{{ .Token }}</p>
  <p style="font-size: 12px; line-height: 1.6; color: #64748b; margin: 0 0 4px;">Kode berlaku 1 jam. Jangan bagikan kode ini ke siapa pun, termasuk yang mengaku dari ARAH.</p>
  <p style="font-size: 12px; line-height: 1.6; color: #64748b; margin: 0;">Kalau kamu tidak merasa mendaftar di ARAH, abaikan email ini.</p>
</div>
```
