// MY PRODUCTS AND SERVICES (product-decisions.md §10b, owner 2026-11-22): the cards made quietly at Create (every new
// Product line, and work that repeats), plus ones added here by hand. Typing a line on an invoice suggests them.
// Tap a card to change its name, price or kind, or to delete it. Opened from Settings.
// At the top: the sales tax % for Product lines (moved here from Settings, owner 2026-11-22).
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BigButton, Chip, Field } from "@/components/form";
import { whileBusy } from "@/components/toast";
import { t } from "@/i18n";
import { api } from "@/lib/api";
import { deleteCard, fetchCards, saveCard } from "@/lib/catalog";
import { fetchSettings, type Settings } from "@/lib/clients";
import { type Card, unitProfit } from "@/lib/cards";
import { parseAmount } from "@/lib/invoice-math";
import { money } from "@/lib/money";
import { radius, useColors } from "@/theme";

type Draft = {
  id?: string;
  kind: Card["kind"];
  name: string;
  description: string;
  price: string;
  cost: string;
};

export default function CatalogScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [rate, setRate] = useState<number | null>(null); // the default sales tax % (Settings)
  const [tax, setTax] = useState<string | null>(null); // the % while typing (saved when leaving the field)
  const [taxError, setTaxError] = useState("");

  // the loader card only the first time (§5d)
  const loaded = useRef(false);
  const load = useCallback(() => {
    (loaded.current ? fetchCards() : whileBusy(fetchCards()))
      .then((c) => {
        loaded.current = true;
        setCards(c);
        setError("");
      })
      .catch((e) =>
        setError(t(e instanceof Error ? e.message : "Could not load.")),
      );
  }, []);
  useFocusEffect(load);
  useFocusEffect(
    useCallback(() => {
      fetchSettings()
        .then((s) => setRate(Number(s.tax_rate) || 0))
        .catch(() => {});
    }, []),
  );

  const saveTax = async () => {
    if (tax === null || rate === null) return;
    const n = tax.trim() ? Number(tax.replace(",", ".")) : 0;
    if (!Number.isFinite(n) || n < 0 || n > 30)
      return setTaxError(
        t("Please check the sales tax: a percent from 0 to 30."),
      );
    setTaxError("");
    setTax(null);
    if (n === rate) return;
    setRate(n);
    try {
      const s = await api<Settings>("/api/settings", {
        method: "PATCH",
        body: { tax_rate: n },
      });
      setRate(Number(s.tax_rate) || 0);
    } catch (e) {
      setTaxError(t(e instanceof Error ? e.message : "Something went wrong."));
    }
  };

  const open = (d: Draft) => {
    setSheetError("");
    setDraft(d);
  };

  const save = async () => {
    if (!draft || busy) return;
    const price = draft.price.trim() ? parseAmount(draft.price) : 0;
    if (!draft.name.trim()) return setSheetError(t("Please enter the name."));
    const cost =
      draft.kind === "product" && draft.cost.trim()
        ? parseAmount(draft.cost)
        : 0;
    if (Number.isNaN(price) || price < 0 || Number.isNaN(cost) || cost < 0)
      return setSheetError(
        t("Please check the prices: numbers only, like 200 or 64.50."),
      );
    setBusy(true);
    try {
      await saveCard(
        {
          kind: draft.kind,
          name: draft.name.trim(),
          description: draft.description.trim(),
          price,
          cost,
        },
        draft.id,
      );
      setDraft(null);
      load();
    } catch (e) {
      setSheetError(
        t(e instanceof Error ? e.message : "Something went wrong."),
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    const id = draft?.id;
    if (!id) return;
    Alert.alert(
      t("Delete this card?"),
      t("Invoices already made keep their lines."),
      [
        { text: t("Cancel"), style: "cancel" },
        {
          text: t("Delete"),
          style: "destructive",
          onPress: async () => {
            await deleteCard(id).catch(() => {});
            setDraft(null);
            load();
          },
        },
      ],
    );
  };

  const group = (kind: Card["kind"], title: string) => {
    const list = (cards ?? []).filter((c) => c.kind === kind);
    if (!list.length) return null;
    return (
      <View style={{ gap: 8 }}>
        <Text style={[styles.section, { color: colors.muted }]}>{title}</Text>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          {list.map((c, i) => (
            <Pressable
              key={c.id}
              onPress={() =>
                open({
                  id: c.id,
                  kind: c.kind,
                  name: c.name,
                  description: c.description ?? "",
                  price: Number(c.price) ? String(Number(c.price)) : "",
                  cost: Number(c.cost) ? String(Number(c.cost)) : "",
                })
              }
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.row,
                i > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.line,
                },
                pressed && { opacity: 0.6 },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={[styles.name, { color: colors.text }]}
                  numberOfLines={2}
                >
                  {c.name}
                </Text>
                {!!c.description && (
                  <Text
                    style={[styles.desc, { color: colors.muted }]}
                    numberOfLines={2}
                  >
                    {c.description}
                  </Text>
                )}
                {c.kind === "product" && Number(c.cost) > 0 && (
                  <Text style={[styles.desc, { color: colors.muted }]}>
                    {t("Purchase price: {amount}", {
                      amount: money(Number(c.cost)),
                    })}
                  </Text>
                )}
              </View>
              <Text style={[styles.price, { color: colors.text }]}>
                {money(Number(c.price))}
              </Text>
              <Text style={[styles.chevron, { color: colors.faint }]}>›</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={[styles.topBtn, { color: colors.accent }]}
          >
            ‹ {t("Back")}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 40,
          gap: 16,
        }}
      >
        <Text style={[styles.title, { color: colors.text }]}>
          {t("My products and services")}
        </Text>
        <Text style={[styles.sub, { color: colors.muted }]}>
          {t(
            "When you type a line on an invoice, these come up: tap one to fill in the name and price. New products and work you repeat are saved here by themselves when you create an invoice.",
          )}
        </Text>
        {/* the sales tax % for Product lines: each invoice starts with it */}
        {rate !== null && (
          <View style={[styles.taxCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.taxTitle, { color: colors.text }]}>
              {t("Sales tax")}
            </Text>
            <Text style={[styles.sub, { color: colors.muted }]}>
              {t(
                "Added only to 📦 Product lines (your own items you sell). Each invoice starts with this %, and you can change it there. Empty = no tax.",
              )}
            </Text>
            <View style={styles.taxRow}>
              <TextInput
                value={tax ?? (rate > 0 ? String(rate) : "")}
                onChangeText={setTax}
                onEndEditing={saveTax}
                placeholder="0"
                placeholderTextColor={colors.faint}
                keyboardType="decimal-pad"
                style={[
                  styles.taxInput,
                  {
                    color: colors.text,
                    borderColor: colors.line,
                    backgroundColor: colors.bg,
                  },
                ]}
              />
              <Text style={[styles.taxTitle, { color: colors.text }]}>%</Text>
            </View>
            {!!taxError && <Text style={styles.error}>{taxError}</Text>}
          </View>
        )}
        <BigButton
          kind="second"
          title={t("＋ Add")}
          onPress={() =>
            open({
              kind: "work",
              name: "",
              description: "",
              price: "",
              cost: "",
            })
          }
        />
        {!!error && <Text style={styles.error}>{error}</Text>}
        {cards && !cards.length && (
          <Text style={[styles.sub, { color: colors.muted }]}>
            {t("Nothing here yet.")}
          </Text>
        )}
        {group("work", t("🔧 Work"))}
        {group("product", t("📦 Products"))}
      </ScrollView>

      {/* change or add a card: a sheet from the bottom in the app's look (§2b) */}
      <Modal
        visible={!!draft}
        transparent
        animationType="slide"
        onRequestClose={() => setDraft(null)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={{
            flex: 1,
            justifyContent: "flex-end",
            paddingTop: insets.top + 12,
          }}
        >
          <Pressable
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: colors.backdrop },
            ]}
            onPress={() => setDraft(null)}
          />
          {draft && (
            // never taller than the space above the keyboard: the fields scroll inside (owner, 2026-11-22)
            <View style={[styles.sheet, { backgroundColor: colors.bg }]}>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[
                  styles.sheetBody,
                  { paddingBottom: Math.max(insets.bottom, 16) },
                ]}
              >
                <View
                  style={[styles.handle, { backgroundColor: colors.line }]}
                />
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  {draft.id ? t("Change the card") : t("New card")}
                </Text>
                <View style={styles.chips}>
                  <Chip
                    label={`🔧 ${t("Work")}`}
                    active={draft.kind === "work"}
                    onPress={() => setDraft({ ...draft, kind: "work" })}
                  />
                  <Chip
                    label={`📦 ${t("Product")}`}
                    active={draft.kind === "product"}
                    onPress={() => setDraft({ ...draft, kind: "product" })}
                  />
                </View>
                <Field
                  label={t("Item name")}
                  value={draft.name}
                  onChangeText={(v) => setDraft({ ...draft, name: v })}
                  autoFocus={!draft.id}
                />
                <Field
                  label={t("Description (optional)")}
                  value={draft.description}
                  onChangeText={(v) => setDraft({ ...draft, description: v })}
                  placeholder={t("e.g. model, size, color, other details")}
                  multiline
                />
                <Field
                  label={
                    draft.kind === "product" ? t("Sale price") : t("Price")
                  }
                  value={draft.price}
                  onChangeText={(v) => setDraft({ ...draft, price: v })}
                  keyboardType="decimal-pad"
                  placeholder="0"
                />
                {/* products: the purchase price, only for counting the profit (never an expense, §10b) */}
                {draft.kind === "product" && (
                  <>
                    <Field
                      label={t("Purchase price (only for your profit)")}
                      value={draft.cost}
                      onChangeText={(v) => setDraft({ ...draft, cost: v })}
                      keyboardType="decimal-pad"
                      placeholder="0"
                    />
                    {(() => {
                      const p = unitProfit(
                        parseAmount(draft.price),
                        parseAmount(draft.cost),
                      );
                      return p ? (
                        <Text
                          style={[
                            styles.sub,
                            { color: p.amount < 0 ? "#E5484D" : colors.muted },
                          ]}
                        >
                          {t("Profit for 1: {amount} ({pct}%)", {
                            amount: money(p.amount),
                            pct: p.pct,
                          })}
                        </Text>
                      ) : null;
                    })()}
                  </>
                )}
                {!!sheetError && <Text style={styles.error}>{sheetError}</Text>}
                <BigButton title={t("Save")} onPress={save} busy={busy} />
                {/* changed my mind: Cancel closes without saving; Delete is apart and red (§6h) */}
                <BigButton
                  kind="quiet"
                  title={t("Cancel")}
                  onPress={() => setDraft(null)}
                />
                {!!draft.id && (
                  <Pressable
                    onPress={remove}
                    hitSlop={8}
                    accessibilityRole="button"
                    style={styles.deleteBtn}
                  >
                    <Text style={styles.deleteText}>
                      {t("Delete this card")}
                    </Text>
                  </Pressable>
                )}
              </ScrollView>
            </View>
          )}
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  topBtn: { fontSize: 17, fontWeight: "600" },
  title: { fontSize: 28, fontWeight: "800", letterSpacing: -0.4 },
  sub: { fontSize: 15 },
  section: { fontSize: 13, fontWeight: "700", letterSpacing: 0.4 },
  card: { borderRadius: radius.md, paddingHorizontal: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    paddingVertical: 10,
  },
  name: { fontSize: 16, fontWeight: "600" },
  desc: { fontSize: 14 },
  price: { fontSize: 16 },
  chevron: { fontSize: 22 },
  error: { color: "#E5484D", fontSize: 14, fontWeight: "600" },
  taxCard: { borderRadius: radius.md, padding: 14, gap: 6 },
  taxTitle: { fontSize: 17, fontWeight: "700" },
  taxRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  taxInput: {
    width: 90,
    height: 46,
    borderRadius: radius.sm,
    borderWidth: 1,
    fontSize: 16,
    textAlign: "center",
  },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    flexShrink: 1,
    maxHeight: "100%",
    overflow: "hidden",
  },
  sheetBody: { padding: 16, gap: 12 },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    marginBottom: 4,
  },
  sheetTitle: { fontSize: 22, fontWeight: "800" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  deleteBtn: { alignSelf: "center", paddingVertical: 6 },
  deleteText: { color: "#E5484D", fontSize: 15, fontWeight: "700" },
});
