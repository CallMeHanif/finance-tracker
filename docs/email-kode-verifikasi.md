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

Desainnya sama dengan email ARAH yang lama. Tombol "Verifikasi Email" diganti kotak kode 6 angka.

```html
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0;padding:0;background:#06101d;">
  <tr>
    <td align="center" style="padding:40px 16px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;">
        <tr>
          <td style="background:#081321;border:1px solid #164e63;border-radius:20px;padding:1px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#07111f;border-radius:19px;">
              <tr>
                <td style="padding:34px 32px;">

                  <div style="width:42px;height:2px;margin-bottom:20px;background:#22d3ee;box-shadow:0 0 12px rgba(34,211,238,0.45);"></div>

                  <h1 style="margin:0 0 10px;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:1.4;color:#ffffff;">
                    Selamat datang di ARAH!
                  </h1>

                  <p style="margin:0 0 22px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.7;color:#94a3b8;">
                    Tinggal satu langkah lagi. Masukkan kode ini di ARAH untuk mulai menggunakan ARAH dan mengatur keuangan dengan lebih terarah.
                  </p>

                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                    <tr>
                      <td align="center" style="background:#0b1b2e;border:1px solid #164e63;border-radius:14px;padding:18px 12px;box-shadow:0 0 20px rgba(34,211,238,0.10);">
                        <p style="margin:0 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#64748b;">
                          Kode verifikasi
                        </p>
                        <p style="margin:0;font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:#ffffff;">
                          {{ .Token }}
                        </p>
                      </td>
                    </tr>
                  </table>

                  <p style="margin:16px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.7;color:#94a3b8;">
                    Kode berlaku 1 jam. Jangan bagikan kode ini ke siapa pun, termasuk yang mengaku dari ARAH.
                  </p>

                  <div style="height:1px;margin:30px 0 20px;background:#163047;"></div>

                  <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.7;color:#64748b;">
                    Kalau kamu tidak merasa membuat akun ARAH, abaikan email ini.
                  </p>

                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding-top:20px;font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#475569;">
            ARAH by Hanif Alkhairi
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```
