package com.tempo.planner;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Pure widget logic that works on snapshot JSON only. Keeping it free of
 * Android classes lets the JVM unit tests cover task toggles, habit toggles,
 * filter matching and labels.
 */
final class WidgetLogic {

    private WidgetLogic() {}

    static String keyFor(Date date) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(date);
    }

    static String formatTime12(String time) {
        if (time == null || time.isEmpty()) return "";
        try {
            Date d = new SimpleDateFormat("HH:mm", Locale.US).parse(time);
            if (d == null) return "";
            return new SimpleDateFormat("h:mm a", Locale.US).format(d);
        } catch (ParseException e) {
            return "";
        }
    }

    /** Text a pending task shows in the Task list widget. */
    static String pendingTime(JSONObject task, String today, boolean forTodayArray) {
        String dueDate = task.optString("dueDate", "");
        String dueTime = task.optString("dueTime", "");
        String formatted = formatTime12(dueTime);
        boolean overdue = !dueDate.isEmpty() && dueDate.compareTo(today) < 0;
        if (forTodayArray) {
            if (overdue) return formatted.isEmpty() ? "Overdue" : "Overdue · " + formatted;
            return formatted;
        }
        if (dueDate.isEmpty()) return "No date";
        if (!formatted.isEmpty()) return formatted;
        return overdue ? "Overdue" : "No time";
    }

    static JSONObject copy(JSONObject source) {
        if (source == null) return null;
        try {
            return new JSONObject(source.toString());
        } catch (JSONException e) {
            return null;
        }
    }

    static int indexOfTask(JSONArray tasks, String taskId) {
        if (tasks == null || taskId == null) return -1;
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject t = tasks.optJSONObject(i);
            if (t != null && taskId.equals(t.optString("id", ""))) return i;
        }
        return -1;
    }

    static boolean containsTask(JSONArray tasks, String taskId) {
        return indexOfTask(tasks, taskId) >= 0;
    }

    static JSONArray removeTask(JSONArray tasks, String taskId) {
        JSONArray out = new JSONArray();
        if (tasks == null) return out;
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject t = tasks.optJSONObject(i);
            if (t == null) continue;
            if (taskId != null && taskId.equals(t.optString("id", ""))) continue;
            out.put(t);
        }
        return out;
    }

    static Set<String> idSet(JSONArray tasks) {
        Set<String> ids = new HashSet<>();
        if (tasks == null) return ids;
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject t = tasks.optJSONObject(i);
            if (t != null) ids.add(t.optString("id", ""));
        }
        return ids;
    }

    static JSONObject findTask(JSONObject snapshot, String taskId) {
        String[] keys = new String[] { "allTasks", "completedTasks", "tasks" };
        for (String key : keys) {
            JSONArray arr = snapshot.optJSONArray(key);
            int index = indexOfTask(arr, taskId);
            if (index >= 0) return arr.optJSONObject(index);
        }
        JSONObject nextDay = snapshot.optJSONObject("nextDay");
        if (nextDay != null) {
            JSONArray arr = nextDay.optJSONArray("tasks");
            int index = indexOfTask(arr, taskId);
            if (index >= 0) return arr.optJSONObject(index);
        }
        return null;
    }

    private static int priorityRank(String priority) {
        if ("high".equals(priority)) return 0;
        if ("medium".equals(priority)) return 1;
        if ("low".equals(priority)) return 2;
        return 3;
    }

    private static int compareTasks(JSONObject a, JSONObject b, String mode, String today) {
        String ad = a.optString("dueDate", "");
        String bd = b.optString("dueDate", "");
        if ("today".equals(mode)) {
            int aOver = !ad.isEmpty() && ad.compareTo(today) < 0 ? 0 : 1;
            int bOver = !bd.isEmpty() && bd.compareTo(today) < 0 ? 0 : 1;
            if (aOver != bOver) return aOver - bOver;
        }
        String ak = ad.isEmpty() ? "9999-12-31" : ad;
        String bk = bd.isEmpty() ? "9999-12-31" : bd;
        if (!ak.equals(bk)) return ak.compareTo(bk) < 0 ? -1 : 1;
        String at = a.optString("dueTime", "");
        String bt = b.optString("dueTime", "");
        if (at.isEmpty()) at = "99:99";
        if (bt.isEmpty()) bt = "99:99";
        if (!at.equals(bt)) return at.compareTo(bt) < 0 ? -1 : 1;
        if ("today".equals(mode)) {
            return priorityRank(a.optString("priority", "none")) - priorityRank(b.optString("priority", "none"));
        }
        return 0;
    }

    /** Insert a pending task in sorted order and keep the array limit. */
    static JSONArray insertSorted(JSONArray array, JSONObject task, String mode, String today) {
        int limit = "today".equals(mode) ? 20 : 200;
        JSONArray out = new JSONArray();
        boolean added = false;
        for (int i = 0; i < (array != null ? array.length() : 0); i++) {
            JSONObject item = array.optJSONObject(i);
            if (item == null) continue;
            if (!added && compareTasks(task, item, mode, today) < 0) {
                if (out.length() < limit) out.put(task);
                added = true;
            }
            if (out.length() < limit) out.put(item);
        }
        if (!added && out.length() < limit) out.put(task);
        return out;
    }

    private static JSONObject pendingEntry(JSONObject base, String today, boolean forTodayArray) throws JSONException {
        JSONObject out = copy(base);
        out.put("done", false);
        String time = pendingTime(out, today, forTodayArray);
        String stored = out.optString("pendingTime", "");
        if (time.isEmpty() && !stored.isEmpty()) time = stored;
        out.put("time", time);
        return out;
    }

    private static boolean isDueBy(JSONObject task, String day) {
        String dueDate = task.optString("dueDate", "");
        return !dueDate.isEmpty() && dueDate.compareTo(day) <= 0;
    }

    private static void updateTimeline(JSONArray items, String taskId, boolean done) throws JSONException {
        if (items == null) return;
        String exact = "task-" + taskId;
        String prefix = exact + "-d";
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            String id = item.optString("id", "");
            if (id.equals(exact) || id.startsWith(prefix)) item.put("done", done);
        }
    }

    private static void updateDayTasks(JSONObject holder, String day, JSONObject base, String taskId, boolean nextDone) throws JSONException {
        if (holder == null) return;
        JSONArray tasks = holder.optJSONArray("tasks");
        boolean had = containsTask(tasks, taskId);
        tasks = removeTask(tasks, taskId);
        int total = holder.optInt("taskCount", tasks.length());
        boolean due = isDueBy(base, day);
        if (nextDone) {
            if (due) total = Math.max(0, total - 1);
        } else if (due) {
            tasks = insertSorted(tasks, pendingEntry(base, day, true), "today", day);
            if (!had) total = total + 1;
        }
        holder.put("taskCount", total);
        holder.put("tasks", tasks);
    }

    private static void rebuildFilterIds(JSONArray filters, String outKey, String pendingKey, String completedKey, Set<String> pendingSet, Set<String> completedSet) throws JSONException {
        if (filters == null) return;
        for (int i = 0; i < filters.length(); i++) {
            JSONObject f = filters.optJSONObject(i);
            if (f == null) continue;
            JSONArray out = new JSONArray();
            JSONArray p = f.optJSONArray(pendingKey);
            if (p != null) {
                for (int j = 0; j < p.length(); j++) {
                    String id = p.optString(j, "");
                    if (pendingSet.contains(id)) out.put(id);
                }
            }
            JSONArray c = f.optJSONArray(completedKey);
            if (c != null) {
                for (int j = 0; j < c.length(); j++) {
                    String id = c.optString(j, "");
                    if (completedSet.contains(id)) out.put(id);
                }
            }
            f.put(outKey, out);
        }
    }

    /**
     * Flip one task in the snapshot and keep every dependent list in step:
     * pending and completed groups, today's rows and count, next-day rows,
     * timeline items and smart filter id lists. Returns the new done state, or
     * null when the task is not in the snapshot.
     */
    static Boolean applyTaskToggle(JSONObject snapshot, String taskId, Date now) throws JSONException {
        if (snapshot == null || taskId == null) return null;
        JSONObject current = findTask(snapshot, taskId);
        if (current == null) return null;

        boolean wasDone;
        if (containsTask(snapshot.optJSONArray("allTasks"), taskId)) wasDone = false;
        else if (containsTask(snapshot.optJSONArray("completedTasks"), taskId)) wasDone = true;
        else wasDone = current.optBoolean("done", false);
        boolean nextDone = !wasDone;

        String today = snapshot.optString("date", keyFor(now));
        JSONObject base = copy(current);

        JSONArray allTasks = snapshot.optJSONArray("allTasks");
        JSONArray completedTasks = snapshot.optJSONArray("completedTasks");

        if (nextDone) {
            String time = base.optString("time", "");
            if (base.optString("dueTime", "").isEmpty() && !time.isEmpty() && !"Done".equals(time)) {
                base.put("pendingTime", time);
            }
            allTasks = removeTask(allTasks, taskId);
            completedTasks = removeTask(completedTasks, taskId);
            JSONObject done = copy(base);
            done.put("done", true);
            done.put("time", "Done");
            JSONArray rebuilt = new JSONArray();
            rebuilt.put(done);
            for (int i = 0; i < completedTasks.length() && rebuilt.length() < 100; i++) {
                JSONObject t = completedTasks.optJSONObject(i);
                if (t != null) rebuilt.put(t);
            }
            snapshot.put("completedTasks", rebuilt);
            snapshot.put("allTasks", allTasks);
        } else {
            completedTasks = removeTask(completedTasks, taskId);
            allTasks = removeTask(allTasks, taskId);
            JSONObject pending = pendingEntry(base, today, false);
            snapshot.put("allTasks", insertSorted(allTasks, pending, "all", today));
            snapshot.put("completedTasks", completedTasks);
        }

        updateDayTasks(snapshot, today, base, taskId, nextDone);
        JSONObject nextDay = snapshot.optJSONObject("nextDay");
        if (nextDay != null) {
            updateDayTasks(nextDay, nextDay.optString("date", today), base, taskId, nextDone);
        }

        updateTimeline(snapshot.optJSONArray("timeline"), taskId, nextDone);
        updateTimeline(snapshot.optJSONArray("timelineNext"), taskId, nextDone);

        Set<String> pendingSet = idSet(snapshot.optJSONArray("allTasks"));
        Set<String> completedSet = idSet(snapshot.optJSONArray("completedTasks"));
        JSONArray filters = snapshot.optJSONArray("taskFilters");
        rebuildFilterIds(filters, "taskIds", "pendingIds", "completedIds", pendingSet, completedSet);
        rebuildFilterIds(filters, "nextTaskIds", "nextPendingIds", "nextCompletedIds", pendingSet, completedSet);

        return Boolean.valueOf(nextDone);
    }

    private static String toggledDetail(String detail, boolean done) {
        if (detail == null || detail.isEmpty() || "Done".equals(detail)) return done ? "Done" : "";
        int slash = detail.indexOf('/');
        if (slash <= 0) return done ? "Done" : "";
        String rest = detail.substring(slash + 1);
        if (rest.isEmpty()) return done ? "Done" : "";
        if (!done) return "0/" + rest;
        // "2/3" -> "3/3", "1/15m" -> "15/15m", "1/2.5L" -> "2.5/2.5L".
        int end = 0;
        boolean dot = false;
        while (end < rest.length()) {
            char ch = rest.charAt(end);
            if (ch >= '0' && ch <= '9') {
                end++;
            } else if (ch == '.' && !dot) {
                dot = true;
                end++;
            } else {
                break;
            }
        }
        String target = rest.substring(0, end);
        return target.isEmpty() ? rest : target + "/" + rest;
    }

    private static void adjustHeat(JSONArray days, String date, int delta) throws JSONException {
        if (days == null) return;
        for (int i = 0; i < days.length(); i++) {
            JSONObject d = days.optJSONObject(i);
            if (d == null || !date.equals(d.optString("date", ""))) continue;
            int total = Math.max(0, d.optInt("total", 0));
            int count = d.optInt("count", 0) + delta;
            if (count < 0) count = 0;
            if (count > total) count = total;
            d.put("count", count);
        }
    }

    private static void adjustGoal(JSONArray goals, String habitId, int delta) throws JSONException {
        if (goals == null) return;
        for (int i = 0; i < goals.length(); i++) {
            JSONObject g = goals.optJSONObject(i);
            if (g == null || !habitId.equals(g.optString("id", ""))) continue;
            int target = Math.max(1, g.optInt("target", 1));
            int progress = g.optInt("progress", 0) + delta;
            if (progress < 0) progress = 0;
            if (progress > target) progress = target;
            g.put("progress", progress);
        }
    }

    /**
     * Flip one habit for the given day and keep the detail text, done count,
     * heatmap days and goal progress in step. Returns the new done state, or
     * null when the habit is not in the snapshot.
     */
    static Boolean applyHabitToggle(JSONObject snapshot, String habitId, String date) throws JSONException {
        if (snapshot == null || habitId == null || habitId.isEmpty()) return null;
        JSONArray habits = snapshot.optJSONArray("habits");
        if (habits == null) return null;
        String day = date == null || date.isEmpty() ? snapshot.optString("date", "") : date;
        JSONObject habit = null;
        for (int i = 0; i < habits.length(); i++) {
            JSONObject h = habits.optJSONObject(i);
            if (h != null && habitId.equals(h.optString("id", ""))) {
                habit = h;
                break;
            }
        }
        if (habit == null) return null;

        boolean nextDone = !habit.optBoolean("done", false);
        habit.put("done", nextDone);
        habit.put("detail", toggledDetail(habit.optString("detail", ""), nextDone));

        int total = snapshot.optInt("habitTotal", habits.length());
        int done = snapshot.optInt("habitDone", 0) + (nextDone ? 1 : -1);
        if (done < 0) done = 0;
        if (total > 0 && done > total) done = total;
        snapshot.put("habitDone", done);

        int delta = nextDone ? 1 : -1;
        adjustHeat(snapshot.optJSONArray("heatDays"), day, delta);
        adjustHeat(snapshot.optJSONArray("heatMonth"), day, delta);
        JSONObject nextDay = snapshot.optJSONObject("nextDay");
        if (nextDay != null) {
            adjustHeat(nextDay.optJSONArray("heatDays"), day, delta);
            adjustHeat(nextDay.optJSONArray("heatMonth"), day, delta);
        }
        adjustGoal(snapshot.optJSONArray("goals"), habitId, delta);
        if (nextDay != null) adjustGoal(nextDay.optJSONArray("goals"), habitId, delta);

        return Boolean.valueOf(nextDone);
    }

    static boolean isBuiltInFilter(String filter) {
        return filter == null || filter.isEmpty() || "all".equals(filter) || "today".equals(filter)
            || "overdue".equals(filter) || "next7".equals(filter) || "high".equals(filter)
            || "nodate".equals(filter) || "completed".equals(filter);
    }

    /** True for built-in filters and for lists or smart filters that still exist in the snapshot. */
    static boolean hasFilterTarget(JSONObject snapshot, String filter) {
        if (isBuiltInFilter(filter)) return true;
        String id;
        String key;
        if (filter.startsWith("list:")) {
            id = filter.substring(5);
            key = "taskLists";
        } else if (filter.startsWith("filter:")) {
            id = filter.substring(7);
            key = "taskFilters";
        } else {
            return true;
        }
        JSONArray items = snapshot != null ? snapshot.optJSONArray(key) : null;
        if (items == null) return false;
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item != null && id.equals(item.optString("id", ""))) return true;
        }
        return false;
    }

    static String filterLabel(JSONObject snapshot, String filter) {
        if (filter == null || filter.isEmpty() || "all".equals(filter)) return "Tasks";
        if ("today".equals(filter)) return "Today";
        if ("overdue".equals(filter)) return "Overdue";
        if ("next7".equals(filter)) return "Next 7 days";
        if ("high".equals(filter)) return "High priority";
        if ("nodate".equals(filter)) return "No date";
        if ("completed".equals(filter)) return "Completed";
        String key;
        String id;
        if (filter.startsWith("list:")) {
            id = filter.substring(5);
            key = "taskLists";
        } else if (filter.startsWith("filter:")) {
            id = filter.substring(7);
            key = "taskFilters";
        } else {
            return "Tasks";
        }
        JSONArray items = snapshot != null ? snapshot.optJSONArray(key) : null;
        if (items != null) {
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item != null && id.equals(item.optString("id", ""))) {
                    return item.optString("name", "Tasks");
                }
            }
        }
        return "Tasks";
    }

    /**
     * Rows for a Task list widget. Built-in filters compare against the real
     * current day, so they roll over at midnight. Smart filters use the saved
     * id list for today, or the next-day list once the date has moved on.
     */
    static List<JSONObject> filterTasks(JSONObject snapshot, String filter, String today, boolean nextIds) {
        List<JSONObject> out = new ArrayList<>();
        JSONArray pending = snapshot != null ? snapshot.optJSONArray("allTasks") : null;
        JSONArray completed = snapshot != null ? snapshot.optJSONArray("completedTasks") : null;
        if (snapshot == null) return out;

        if (filter != null && filter.startsWith("filter:")) {
            String id = filter.substring(7);
            JSONArray filters = snapshot.optJSONArray("taskFilters");
            if (filters == null) return out;
            Map<String, JSONObject> byId = new HashMap<>();
            if (pending != null) {
                for (int i = 0; i < pending.length(); i++) {
                    JSONObject t = pending.optJSONObject(i);
                    if (t != null) byId.put(t.optString("id", ""), t);
                }
            }
            if (completed != null) {
                for (int i = 0; i < completed.length(); i++) {
                    JSONObject t = completed.optJSONObject(i);
                    if (t != null && !byId.containsKey(t.optString("id", ""))) {
                        byId.put(t.optString("id", ""), t);
                    }
                }
            }
            for (int i = 0; i < filters.length(); i++) {
                JSONObject item = filters.optJSONObject(i);
                if (item == null || !id.equals(item.optString("id", ""))) continue;
                JSONArray ids = nextIds ? item.optJSONArray("nextTaskIds") : item.optJSONArray("taskIds");
                if (ids == null && nextIds) ids = item.optJSONArray("taskIds");
                if (ids == null) return out;
                for (int j = 0; j < ids.length(); j++) {
                    JSONObject t = byId.get(ids.optString(j, ""));
                    if (t != null) out.add(t);
                }
                return out;
            }
            return out;
        }

        if ("completed".equals(filter)) {
            if (completed != null) {
                for (int i = 0; i < completed.length(); i++) {
                    JSONObject t = completed.optJSONObject(i);
                    if (t != null) out.add(t);
                }
            }
            return out;
        }

        if (pending == null) return out;
        String weekEnd = addDays(today, 6);
        for (int i = 0; i < pending.length(); i++) {
            JSONObject t = pending.optJSONObject(i);
            if (t == null) continue;
            String due = t.optString("dueDate", "");
            String listId = t.optString("listId", "");
            String priority = t.optString("priority", "none");
            boolean match;
            if (filter == null || filter.isEmpty() || "all".equals(filter)) {
                match = true;
            } else if (filter.startsWith("list:")) {
                match = filter.substring(5).equals(listId);
            } else if ("today".equals(filter)) {
                match = !due.isEmpty() && due.compareTo(today) <= 0;
            } else if ("overdue".equals(filter)) {
                match = !due.isEmpty() && due.compareTo(today) < 0;
            } else if ("next7".equals(filter)) {
                match = !due.isEmpty() && due.compareTo(today) >= 0 && due.compareTo(weekEnd) <= 0;
            } else if ("high".equals(filter)) {
                match = "high".equals(priority);
            } else if ("nodate".equals(filter)) {
                match = due.isEmpty();
            } else {
                match = true;
            }
            if (match) out.add(t);
        }
        return out;
    }

    static String addDays(String dateKey, int days) {
        try {
            Date date = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(dateKey);
            if (date == null) return dateKey;
            java.util.Calendar c = java.util.Calendar.getInstance();
            c.setTime(date);
            c.add(java.util.Calendar.DAY_OF_MONTH, days);
            return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(c.getTime());
        } catch (Exception e) {
            return dateKey;
        }
    }

    /** Keep timeline items of one kind (or all items when the filter is "all"). */
    static JSONArray filterTimeline(JSONArray items, String filter) {
        if (items == null) return new JSONArray();
        if (filter == null || filter.isEmpty() || "all".equals(filter)) return items;
        JSONArray out = new JSONArray();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item != null && filter.equals(item.optString("kind", ""))) out.put(item);
        }
        return out;
    }

    static String timelineLabel(String filter) {
        if ("task".equals(filter)) return "Tasks today";
        if ("event".equals(filter)) return "Events today";
        if ("focus".equals(filter)) return "Focus today";
        if ("countdown".equals(filter)) return "Moments today";
        if ("habit".equals(filter)) return "Habits today";
        return "Today's timeline";
    }
}
