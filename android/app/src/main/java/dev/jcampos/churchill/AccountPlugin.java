package dev.jcampos.churchill;

import android.content.pm.PackageManager;
import android.os.CancellationSignal;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

/**
 * El selector de cuentas de Google del propio Android, encima del juego y sin abrir el navegador (src/account/google.js).
 * Entrega el comprobante firmado; quien lo revisa y abre la sesión es el servidor de Tsuru.
 */
@CapacitorPlugin(name = "TsuruAccount")
public class AccountPlugin extends Plugin {
    private static final String PLAY_SERVICES = "com.google.android.gms";

    /** Sin los servicios de Google no hay selector: el juego deja el correo como forma de entrar. */
    @PluginMethod
    public void available(PluginCall call) {
        boolean here;
        try {
            here = getContext().getPackageManager().getApplicationInfo(PLAY_SERVICES, 0).enabled;
        } catch (PackageManager.NameNotFoundException e) {
            here = false;
        }
        call.resolve(new JSObject().put("available", here));
    }

    @PluginMethod
    public void pick(PluginCall call) {
        final String clientId = call.getString("clientId");
        final String nonce = call.getString("nonce");
        if (clientId == null || nonce == null) {
            call.reject("clientId and nonce are required", "INVALID");
            return;
        }
        final GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build())
            .build();
        CredentialManager.create(getContext()).getCredentialAsync(getActivity(), request, new CancellationSignal(),
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse result) {
                    final Credential picked = result.getCredential();
                    if (picked instanceof CustomCredential
                        && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(picked.getType())) {
                        call.resolve(new JSObject().put("credential", GoogleIdTokenCredential.createFrom(picked.getData()).getIdToken()));
                    } else {
                        call.reject("Unexpected credential", "UNAVAILABLE");
                    }
                }

                @Override
                public void onError(GetCredentialException e) {
                    call.reject("Google sign-in did not finish",
                        e instanceof GetCredentialCancellationException ? "CANCELED" : "UNAVAILABLE");
                }
            });
    }

    /** Al cerrar sesión, el teléfono deja de recordar qué cuenta se usó. */
    @PluginMethod
    public void forget(PluginCall call) {
        CredentialManager.create(getContext()).clearCredentialStateAsync(new ClearCredentialStateRequest(), new CancellationSignal(),
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<Void, ClearCredentialException>() {
                @Override
                public void onResult(Void result) {
                    call.resolve();
                }

                @Override
                public void onError(ClearCredentialException e) {
                    call.resolve();
                }
            });
    }
}
