package dev.jjn8805.secondbrain.widgets

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.widget.Toast

/**
 * "Share → Second Brain" from any app (a web page, a message). It only queues a capture for the Inbox
 * (the app validates and saves it next time it opens), so what another app sends never reaches storage unchecked.
 */
class ShareActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val text = if (intent?.action == Intent.ACTION_SEND && intent.type == "text/plain")
            intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString().orEmpty().trim() else ""
        val title = intent?.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.toString().orEmpty().trim()
        if (text.isNotEmpty()) {
            val ok = Store.capture(this, text, title)
            Widgets.refreshAll(this)
            Toast.makeText(this, if (ok) R.string.widget_saved else R.string.widget_queue_full, Toast.LENGTH_LONG).show()
        }
        finish()
    }
}
