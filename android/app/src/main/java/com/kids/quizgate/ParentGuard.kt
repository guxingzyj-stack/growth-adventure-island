package com.kids.quizgate

import android.content.Context
import android.os.SystemClock
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Locale
import java.util.UUID
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/** 独立家长身份、独立密码与可撤销会话；旧密码原样迁移给首位主管理员。 */
object ParentGuard {
    private const val KEY = "parent_accounts_v1"
    private const val OWNER = "parent-1"
    private const val TTL = 30 * 60 * 1000L
    private val random = SecureRandom()
    private val credentials = Any()
    private data class Session(val id: String, val name: String, val role: String, val until: Long)
    private val sessions = linkedMapOf<String, Session>()
    @Volatile private var nativeUntil = 0L
    @Volatile private var nativeId = OWNER
    @Volatile private var nativeRole = "owner"
    @Volatile private var nativeName = "家长"
    fun nativeAllowed() = SystemClock.elapsedRealtime() < nativeUntil
    fun nativeOwner() = nativeAllowed() && nativeRole == "owner"
    fun nativeManager() = nativeAllowed() && nativeRole != "viewer"
    fun nativeReadOnly() = nativeRole == "viewer"
    fun nativeAccountName() = nativeName
    fun allowNative() { nativeUntil = SystemClock.elapsedRealtime() + 2 * 60 * 1000L }
    fun clearNative() { nativeUntil = 0L }
    private fun accounts(ctx: Context): JSONObject {
        val sp = Prefs.app(ctx)
        sp.getString(KEY, null)?.let {
            val existing = JSONObject(it)
            if (!existing.has("distinctSalt") && users(existing).isNotEmpty()) {
                val primary = users(existing).first { u -> u.getString("id") == OWNER }
                existing.put("distinctSalt", primary.getString("salt")); primary.put("distinctHash", primary.getString("hash"))
                check(sp.edit().putString(KEY, existing.toString()).commit())
            }
            return existing
        }
        val users = JSONArray()
        if (sp.contains("parent_pin_hash")) users.put(JSONObject().put("id", OWNER).put("name", "家长").put("role", "owner")
            .put("salt", sp.getString("parent_pin_salt", "")).put("hash", sp.getString("parent_pin_hash", "")))
        val value = JSONObject().put("revision", 1).put("users", users)
        if (users.length() > 0) { val primary = users.getJSONObject(0); value.put("distinctSalt", primary.getString("salt")); primary.put("distinctHash", primary.getString("hash")) }
        check(sp.edit().putString(KEY, value.toString()).commit()) { "家长档案保存失败" }; return value
    }
    private fun users(data: JSONObject) = data.getJSONArray("users").let { a -> (0 until a.length()).map { a.getJSONObject(it) } }
    // 首页轮询不能等待后台密码派生计算持有的锁；主管理员始终保留兼容凭据。
    fun configured(ctx: Context) = Prefs.app(ctx).contains("parent_pin_hash")
    private fun session(value: String?) = sessions[value]?.takeIf { it.until > SystemClock.elapsedRealtime() }
    @Synchronized fun authorized(value: String?) = session(value) != null
    @Synchronized fun owner(value: String?) = session(value)?.role == "owner"
    @Synchronized fun readOnly(value: String?) = session(value)?.role == "viewer"
    @Synchronized fun actor(value: String?): JSONObject? = session(value)?.let { JSONObject().put("id", it.id).put("name", it.name).put("role", it.role) }
    @Synchronized fun state(ctx: Context, value: String?) = JSONObject().put("configured", configured(ctx)).put("authorized", authorized(value))
        .put("retryAfterSeconds", 0).put("accountsSupported", true).put("actor", actor(value) ?: JSONObject.NULL)
    fun publicUsers(ctx: Context): JSONArray = synchronized(credentials) { JSONArray(users(accounts(ctx)).map { JSONObject().put("id", it.getString("id")).put("name", it.getString("name")).put("role", it.getString("role")).put("enabled", it.optBoolean("enabled", true)) }) }
    private fun derive(pin: String, salt: ByteArray): ByteArray {
        val spec = PBEKeySpec(pin.toCharArray(), salt, 120000, 256)
        return try { SecretKeyFactory.getInstance("PBKDF2WithHmacSHA1").generateSecret(spec).encoded } finally { spec.clearPassword() }
    }
    private fun matches(pin: String, user: JSONObject) = MessageDigest.isEqual(Base64.decode(user.getString("hash"), Base64.NO_WRAP), derive(pin, Base64.decode(user.getString("salt"), Base64.NO_WRAP)))
    private fun normalize(name: String) = name.trim().lowercase(Locale.ROOT)
    private fun validName(name: String): String {
        val value = name.trim(); require(value.length in 1..20 && value.none { it.isWhitespace() || it.isISOControl() }) { "家长账号请输入 1–20 个非空白字符" }; return value
    }
    private fun password(pin: String, confirmation: String, others: List<JSONObject>, data: JSONObject): String? {
        require(Regex("^[0-9]{6}$").matches(pin) && pin == confirmation) { "请输入两次相同的 6 位数字密码" }
        val distinct = if (data.has("distinctSalt")) Base64.encodeToString(derive(pin, Base64.decode(data.getString("distinctSalt"), Base64.NO_WRAP)), Base64.NO_WRAP) else null
        // 共用家庭随机盐的慢派生值只用于检查重复，仍保留每位家长独立随机盐的验证值。
        require(others.none { if (distinct != null && it.has("distinctHash")) distinct == it.getString("distinctHash") else matches(pin, it) }) { "请设置与其他家长不同的管理密码" }
        return distinct
    }
    private fun credential(user: JSONObject, pin: String) {
        val salt = ByteArray(16).also { random.nextBytes(it) }; user.put("salt", Base64.encodeToString(salt, Base64.NO_WRAP))
            .put("hash", Base64.encodeToString(derive(pin, salt), Base64.NO_WRAP))
    }
    private fun save(ctx: Context, data: JSONObject) {
        data.put("revision", data.getInt("revision") + 1); val edit = Prefs.app(ctx).edit().putString(KEY, data.toString())
        users(data).find { it.getString("id") == OWNER }?.let { edit.putString("parent_pin_hash", it.getString("hash")).putString("parent_pin_salt", it.getString("salt")) }
        check(edit.commit()) { "家长档案保存失败" }
    }
    @Synchronized private fun revoke(id: String) { sessions.entries.removeAll { it.value.id == id }; if (nativeId == id) clearNative() }
    private fun verified(ctx: Context, pin: String, name: String): JSONObject {
        val user = users(accounts(ctx)).find { normalize(it.getString("name")) == normalize(name) }
        require(user?.optBoolean("enabled", true) != false) { "家长账号已停用，请联系主管理员" }
        val id = user?.getString("id") ?: "unknown"; val sp = Prefs.app(ctx); val lock = sp.getLong("parent_lock_$id", 0)
        require(System.currentTimeMillis() >= lock) { "尝试次数较多，请 ${(lock - System.currentTimeMillis() + 999) / 1000} 秒后再试" }
        if (user == null || !Regex("^[0-9]{6}$").matches(pin) || !matches(pin, user)) {
            val count = sp.getInt("parent_fail_$id", 0) + 1
            sp.edit().putInt("parent_fail_$id", if (count >= 5) 0 else count).putLong("parent_lock_$id", if (count >= 5) System.currentTimeMillis() + 60000 else 0).commit()
            throw IllegalArgumentException("家长账号或管理密码不正确")
        }
        sp.edit().remove("parent_fail_$id").remove("parent_lock_$id").apply(); return user
    }
    fun check(ctx: Context, pin: String, name: String = "家长") = synchronized(credentials) {
        val user = verified(ctx, pin, name); nativeId = user.getString("id"); nativeRole = user.getString("role"); nativeName = user.getString("name")
    }
    fun set(ctx: Context, pin: String, confirmation: String, replacing: Boolean = false, name: String = "家长") = synchronized(credentials) {
        val data = accounts(ctx)
        if (replacing) { require(nativeAllowed()) { "家长验证已过期" }; changeUser(ctx, data, nativeId, pin, confirmation); return@synchronized }
        require(users(data).isEmpty()) { "家长管理密码已经设置" }; password(pin, confirmation, emptyList(), data)
        val user = JSONObject().put("id", OWNER).put("name", validName(name)).put("role", "owner"); credential(user, pin)
        data.put("distinctSalt", user.getString("salt")); user.put("distinctHash", user.getString("hash"))
        data.getJSONArray("users").put(user); save(ctx, data); nativeId = OWNER; nativeRole = "owner"; nativeName = user.getString("name")
    }
    private fun changeUser(ctx: Context, data: JSONObject, id: String, pin: String, confirmation: String) {
        val user = users(data).find { it.getString("id") == id } ?: throw IllegalArgumentException("家长账号不存在")
        val distinct = password(pin, confirmation, users(data).filter { it.getString("id") != id }, data); credential(user, pin); user.put("distinctHash", distinct); save(ctx, data); revoke(id)
    }
    fun change(ctx: Context, value: String?, pin: String, confirmation: String): String = synchronized(credentials) {
        val s = synchronized(this) { session(value) } ?: throw IllegalArgumentException("请先完成家长验证")
        changeUser(ctx, accounts(ctx), s.id, pin, confirmation); issue(s.id, s.name, s.role)
    }
    fun unlock(ctx: Context, pin: String, name: String = "家长"): String = synchronized(credentials) {
        val user = verified(ctx, pin, name); issue(user.getString("id"), user.getString("name"), user.getString("role"))
    }
    @Synchronized fun issue(): String = issue(nativeId, nativeName, nativeRole)
    @Synchronized private fun issue(id: String, name: String, role: String): String {
        sessions.entries.removeAll { it.value.until <= SystemClock.elapsedRealtime() }; while (sessions.size >= 32) sessions.remove(sessions.keys.first())
        val value = Base64.encodeToString(ByteArray(24).also { random.nextBytes(it) }, Base64.NO_WRAP or Base64.URL_SAFE)
        sessions[value] = Session(id, name, role, SystemClock.elapsedRealtime() + TTL); return value
    }
    fun members(ctx: Context, value: String?): JSONObject = synchronized(credentials) {
        require(authorized(value)) { "请先完成家长验证" }; val data = accounts(ctx)
        JSONObject().put("revision", data.getInt("revision")).put("users", publicUsers(ctx)).put("actor", actor(value))
    }
    fun update(ctx: Context, value: String?, body: JSONObject): JSONObject = synchronized(credentials) {
        val s = synchronized(this) { session(value) } ?: throw IllegalArgumentException("请先完成家长验证"); val data = accounts(ctx)
        if (body.optInt("expectedRevision", -1) != data.getInt("revision")) throw ParentSettings.Conflict("家长成员已被修改，请刷新后重试")
        val all = users(data)
        when (body.optString("action")) {
            "add" -> {
                require(s.role == "owner") { "只有主管理员可以添加家长" }; require(all.size < 8) { "最多添加 8 位家长" }
                val name = validName(body.optString("name")); require(all.none { normalize(it.getString("name")) == normalize(name) }) { "家长账号已存在" }
                val role = body.optString("role", "parent"); require(role in listOf("parent", "viewer")) { "请选择共同家长或只读家长" }
                val distinct = password(body.optString("pin"), body.optString("confirmation"), all, data)
                val user = JSONObject().put("id", "parent-" + UUID.randomUUID().toString()).put("name", name).put("role", role).put("enabled", true)
                credential(user, body.getString("pin")); user.put("distinctHash", distinct); data.getJSONArray("users").put(user); save(ctx, data)
            }
            "remove" -> {
                require(s.role == "owner") { "只有主管理员可以移除家长" }; val id = body.getString("parentId")
                require(all.any { it.getString("id") == id && it.getString("role") != "owner" }) { "主管理员不能被移除" }
                data.put("users", JSONArray(all.filter { it.getString("id") != id })); save(ctx, data); revoke(id)
            }
            "edit" -> {
                require(s.role == "owner") { "只有主管理员可以管理其他家长账号" }
                val id = body.getString("parentId"); val target = all.find { it.getString("id") == id } ?: throw IllegalArgumentException("家长账号不存在")
                val name = validName(body.optString("name", target.getString("name")))
                require(all.none { it.getString("id") != id && normalize(it.getString("name")) == normalize(name) }) { "家长账号已存在" }
                val role = body.optString("role", target.getString("role"))
                require(body.opt("enabled") == null || body.opt("enabled") is Boolean) { "账号状态无效" }
                val enabled = body.optBoolean("enabled", target.optBoolean("enabled", true))
                if (id == OWNER) require(role == "owner" && enabled) { "主管理员不能停用或降为其他角色" }
                else require(role in listOf("parent", "viewer")) { "请选择共同家长或只读家长" }
                val pin = body.optString("pin")
                if (pin.isNotEmpty() || body.optString("confirmation").isNotEmpty()) {
                    val distinct = password(pin, body.optString("confirmation"), all.filter { it.getString("id") != id }, data)
                    credential(target, pin); target.put("distinctHash", distinct)
                }
                target.put("name", name).put("role", role).put("enabled", enabled); save(ctx, data); revoke(id)
                if (id == s.id) return@synchronized JSONObject().put("session", issue(id, name, role)).put("actor", actorFor(target))
            }
            "renameSelf" -> {
                val name = validName(body.optString("name")); require(all.none { it.getString("id") != s.id && normalize(it.getString("name")) == normalize(name) }) { "家长账号已存在" }
                all.first { it.getString("id") == s.id }.put("name", name); save(ctx, data); revoke(s.id)
                return@synchronized JSONObject().put("session", issue(s.id, name, s.role)).put("actor", JSONObject().put("id", s.id).put("name", name).put("role", s.role))
            }
            else -> throw IllegalArgumentException("未知家长管理操作")
        }
        members(ctx, value)
    }
    private fun actorFor(user: JSONObject) = JSONObject().put("id", user.getString("id")).put("name", user.getString("name")).put("role", user.getString("role"))
    @Synchronized fun lock(value: String?) { sessions.remove(value); clearNative() }
}
