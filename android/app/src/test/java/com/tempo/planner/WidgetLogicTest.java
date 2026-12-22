package com.tempo.planner;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.Date;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

/** JVM tests for the pure widget logic: task toggles, habit toggles, filters and labels. */
public class WidgetLogicTest {

    private static final String TODAY = "2026-06-10";
    private static final String TOMORROW = "2026-06-11";

    private static JSONObject task(String id, String title, String listId, String dueDate, String dueTime, String priority, boolean done) throws Exception {
        JSONObject t = new JSONObject();
        t.put("id", id);
        t.put("title", title);
        t.put("color", "#4f6ef7");
        t.put("listId", listId);
        t.put("dueDate", dueDate);
        t.put("dueTime", dueTime);
        t.put("priority", priority);
        t.put("done", done);
        t.put("time", done ? "Done" : WidgetLogic.pendingTime(t, TODAY, false));
        return t;
    }

    /** Seven heatmap days where the given day sits at {@code at} (6 for today, 5 for the next day's view). */
    private static JSONArray heatAt(int at, String day, int count, int total) throws Exception {
        JSONArray days = new JSONArray();
        for (int i = 0; i < 7; i++) {
            JSONObject d = new JSONObject();
            d.put("date", i == at ? day : "2026-06-" + (i < 9 ? "0" : "") + (1 + i));
            d.put("count", i == at ? count : 0);
            d.put("total", i == at ? total : 0);
            days.put(d);
        }
        return days;
    }

    private static JSONArray heat(String day, int count, int total) throws Exception {
        return heatAt(6, day, count, total);
    }

    private static JSONObject filter(String id, String name, String[] taskIds, String[] pendingIds, String[] completedIds, String[] nextTaskIds, String[] nextPendingIds, String[] nextCompletedIds) throws Exception {
        JSONObject f = new JSONObject();
        f.put("id", id);
        f.put("name", name);
        f.put("taskIds", new JSONArray(taskIds));
        f.put("pendingIds", new JSONArray(pendingIds));
        f.put("completedIds", new JSONArray(completedIds));
        f.put("nextTaskIds", new JSONArray(nextTaskIds));
        f.put("nextPendingIds", new JSONArray(nextPendingIds));
        f.put("nextCompletedIds", new JSONArray(nextCompletedIds));
        return f;
    }

    private static JSONObject snapshot() throws Exception {
        JSONObject s = new JSONObject();
        s.put("date", TODAY);
        s.put("timelineNextDate", TOMORROW);

        JSONObject today = task("t-today", "Today thing", "inbox", TODAY, "14:00", "medium", false);
        today.put("time", "2:00 PM");
        JSONObject over = task("t-over", "Overdue thing", "work", "2026-06-09", "10:00", "high", false);
        over.put("time", "Overdue");
        JSONObject future = task("t-future", "Future thing", "inbox", "2026-06-20", "", "none", false);
        future.put("time", "No date");
        JSONObject nodate = task("t-nodate", "Someday thing", "inbox", "", "", "none", false);
        nodate.put("time", "No date");
        JSONObject done = task("t-done", "Done thing", "inbox", TODAY, "", "none", true);

        s.put("allTasks", new JSONArray(new Object[] { over, today, future, nodate }));
        s.put("completedTasks", new JSONArray(new Object[] { done }));

        JSONObject rowToday = task("t-today", "Today thing", "inbox", TODAY, "14:00", "medium", false);
        rowToday.put("time", "2:00 PM");
        JSONObject rowOver = task("t-over", "Overdue thing", "work", "2026-06-09", "10:00", "high", false);
        rowOver.put("time", "Overdue · 10:00 AM");
        s.put("tasks", new JSONArray(new Object[] { rowOver, rowToday }));
        s.put("taskCount", 2);

        JSONArray timeline = new JSONArray();
        JSONObject tl = new JSONObject();
        tl.put("id", "task-t-today");
        tl.put("title", "Today thing");
        tl.put("done", false);
        timeline.put(tl);
        s.put("timeline", timeline);
        JSONArray timelineNext = new JSONArray();
        JSONObject tln = new JSONObject();
        tln.put("id", "task-t-today");
        tln.put("title", "Today thing");
        tln.put("done", false);
        timelineNext.put(tln);
        s.put("timelineNext", timelineNext);

        s.put("taskLists", new JSONArray(new Object[] {
            new JSONObject().put("id", "inbox").put("name", "Inbox"),
            new JSONObject().put("id", "work").put("name", "Work")
        }));
        s.put("taskFilters", new JSONArray(new Object[] {
            // Active filter: matches t-today while pending only.
            filter("f-active", "Active week", new String[] { "t-today" },
                new String[] { "t-today" }, new String[] {},
                new String[] { "t-today" }, new String[] { "t-today" }, new String[] {}),
            // Completed filter: matches t-today while completed only.
            filter("f-done", "Finished", new String[] {},
                new String[] {}, new String[] { "t-today" },
                new String[] {}, new String[] {}, new String[] { "t-today" })
        }));

        s.put("habits", new JSONArray(new Object[] {
            new JSONObject().put("id", "h-count").put("name", "Water").put("detail", "2/3").put("done", false).put("color", "#4f6ef7"),
            new JSONObject().put("id", "h-goal").put("name", "Read").put("detail", "1/2").put("done", false).put("color", "#8b5cf6")
        }));
        s.put("habitDone", 0);
        s.put("habitTotal", 2);
        s.put("heatDays", heat(TODAY, 0, 3));
        s.put("heatMonth", heat(TODAY, 0, 3));
        s.put("goals", new JSONArray(new Object[] {
            new JSONObject().put("id", "h-goal").put("name", "Read").put("progress", 1).put("target", 2)
        }));

        JSONObject nextDay = new JSONObject();
        nextDay.put("date", TOMORROW);
        nextDay.put("tasks", new JSONArray(new Object[] { over, today }));
        nextDay.put("taskCount", 2);
        nextDay.put("habits", new JSONArray());
        nextDay.put("habitDone", 0);
        nextDay.put("habitTotal", 0);
        nextDay.put("heatDays", heatAt(5, TODAY, 0, 3));
        nextDay.put("heatMonth", heat(TODAY, 0, 3));
        nextDay.put("goals", new JSONArray(new Object[] {
            new JSONObject().put("id", "h-goal").put("name", "Read").put("progress", 1).put("target", 2)
        }));
        s.put("nextDay", nextDay);
        return s;
    }

    private static JSONArray ids(JSONObject s, String key) throws Exception {
        JSONArray out = new JSONArray();
        JSONArray arr = s.optJSONArray(key);
        if (arr == null) return out;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject t = arr.optJSONObject(i);
            if (t != null) out.put(t.optString("id"));
        }
        return out;
    }

    private static JSONObject filterById(JSONObject s, String id) throws Exception {
        JSONArray filters = s.getJSONArray("taskFilters");
        for (int i = 0; i < filters.length(); i++) {
            if (id.equals(filters.getJSONObject(i).getString("id"))) return filters.getJSONObject(i);
        }
        return null;
    }

    @Test
    public void taskToggleMovesTaskBetweenGroupsAndKeepsFiltersInStep() throws Exception {
        JSONObject s = snapshot();
        Boolean next = WidgetLogic.applyTaskToggle(s, "t-today", new Date());
        assertEquals(Boolean.TRUE, next);

        // Pending group loses the task; completed group gets it first.
        assertEquals("[\"t-over\",\"t-future\",\"t-nodate\"]", ids(s, "allTasks").toString());
        assertEquals("[\"t-today\",\"t-done\"]", ids(s, "completedTasks").toString());
        assertEquals("Done", s.getJSONArray("completedTasks").getJSONObject(0).getString("time"));
        assertTrue(s.getJSONArray("completedTasks").getJSONObject(0).getBoolean("done"));

        // Today rows and count drop a row. Next-day rows and count do too.
        assertEquals("[\"t-over\"]", ids(s, "tasks").toString());
        assertEquals(1, s.getInt("taskCount"));
        JSONObject nextDay = s.getJSONObject("nextDay");
        assertEquals("[\"t-over\"]", ids(nextDay, "tasks").toString());
        assertEquals(1, nextDay.getInt("taskCount"));

        // Both timeline lists show the task as done.
        assertTrue(s.getJSONArray("timeline").getJSONObject(0).getBoolean("done"));
        assertTrue(s.getJSONArray("timelineNext").getJSONObject(0).getBoolean("done"));

        // Smart filters move the id from the active filter to the completed filter, for both days.
        JSONObject active = filterById(s, "f-active");
        JSONObject finished = filterById(s, "f-done");
        assertEquals("[]", active.getJSONArray("taskIds").toString());
        assertEquals("[\"t-today\"]", finished.getJSONArray("taskIds").toString());
        assertEquals("[]", active.getJSONArray("nextTaskIds").toString());
        assertEquals("[\"t-today\"]", finished.getJSONArray("nextTaskIds").toString());
    }

    @Test
    public void taskToggleBackRestoresPendingGroupRowAndTime() throws Exception {
        JSONObject s = snapshot();
        WidgetLogic.applyTaskToggle(s, "t-today", new Date());
        Boolean next = WidgetLogic.applyTaskToggle(s, "t-today", new Date());
        assertEquals(Boolean.FALSE, next);

        assertTrue(ids(s, "allTasks").toString().contains("\"t-today\""));
        assertEquals("[\"t-done\"]", ids(s, "completedTasks").toString());
        assertEquals("[\"t-over\",\"t-today\"]", ids(s, "tasks").toString());
        assertEquals("2:00 PM", s.getJSONArray("tasks").getJSONObject(1).getString("time"));
        assertEquals(2, s.getInt("taskCount"));
        JSONArray nextRows = s.getJSONObject("nextDay").getJSONArray("tasks");
        assertEquals(2, nextRows.length());
        assertEquals("[\"t-today\"]", filterById(s, "f-active").getJSONArray("taskIds").toString());
        assertEquals("[]", filterById(s, "f-done").getJSONArray("taskIds").toString());
        assertFalse(s.getJSONArray("timeline").getJSONObject(0).getBoolean("done"));
    }

    @Test
    public void taskToggleIgnoresUnknownTask() throws Exception {
        JSONObject s = snapshot();
        assertNull(WidgetLogic.applyTaskToggle(s, "nope", new Date()));
    }

    @Test
    public void habitToggleKeepsDetailHeatDaysAndGoalProgressInStep() throws Exception {
        JSONObject s = snapshot();
        Boolean next = WidgetLogic.applyHabitToggle(s, "h-count", TODAY);
        assertEquals(Boolean.TRUE, next);
        JSONObject habit = s.getJSONArray("habits").getJSONObject(0);
        assertTrue(habit.getBoolean("done"));
        assertEquals("3/3", habit.getString("detail"));
        assertEquals(1, s.getInt("habitDone"));
        assertEquals(1, s.getJSONArray("heatDays").getJSONObject(6).getInt("count"));
        assertEquals(1, s.getJSONArray("heatMonth").getJSONObject(6).getInt("count"));
        // Tomorrow's heatmap still contains today as its second-to-last day.
        assertEquals(1, s.getJSONObject("nextDay").getJSONArray("heatDays").getJSONObject(5).getInt("count"));
        // Toggling the goal habit adds one more done habit to today's heat cell and the goal count.
        WidgetLogic.applyHabitToggle(s, "h-goal", TODAY);
        assertEquals("2/2", s.getJSONArray("habits").getJSONObject(1).getString("detail"));
        assertEquals(2, s.getJSONArray("goals").getJSONObject(0).getInt("progress"));
        assertEquals(2, s.getJSONObject("nextDay").getJSONArray("goals").getJSONObject(0).getInt("progress"));
        assertEquals(2, s.getInt("habitDone"));
        assertEquals(2, s.getJSONArray("heatDays").getJSONObject(6).getInt("count"));
        assertEquals(2, s.getJSONArray("heatMonth").getJSONObject(6).getInt("count"));

        // Undo the goal habit, then toggle the count habit back: detail, done count and heat cell reset.
        WidgetLogic.applyHabitToggle(s, "h-goal", TODAY);
        assertEquals(1, s.getJSONArray("goals").getJSONObject(0).getInt("progress"));
        WidgetLogic.applyHabitToggle(s, "h-count", TODAY);
        assertEquals("0/3", s.getJSONArray("habits").getJSONObject(0).getString("detail"));
        assertFalse(s.getJSONArray("habits").getJSONObject(0).getBoolean("done"));
        assertEquals(0, s.getInt("habitDone"));
        assertEquals(0, s.getJSONArray("heatDays").getJSONObject(6).getInt("count"));
    }

    @Test
    public void habitToggleDoesNotCountPastTotal() throws Exception {
        JSONObject s = snapshot();
        s.put("habitDone", 2);
        WidgetLogic.applyHabitToggle(s, "h-count", TODAY);
        assertEquals(2, s.getInt("habitDone"));
        assertNull(WidgetLogic.applyHabitToggle(s, "missing", TODAY));
    }

    @Test
    public void builtInFiltersUseTheRealDay() throws Exception {
        JSONObject s = snapshot();
        // On the snapshot day: today includes overdue + due today, next7 starts today.
        assertEquals("[\"t-over\",\"t-today\"]", idsOf(WidgetLogic.filterTasks(s, "today", TODAY, false)));
        assertEquals("[\"t-over\"]", idsOf(WidgetLogic.filterTasks(s, "overdue", TODAY, false)));
        assertEquals("[\"t-today\"]", idsOf(WidgetLogic.filterTasks(s, "next7", TODAY, false)));
        assertEquals("[\"t-over\"]", idsOf(WidgetLogic.filterTasks(s, "high", TODAY, false)));
        assertEquals("[\"t-nodate\"]", idsOf(WidgetLogic.filterTasks(s, "nodate", TODAY, false)));
        assertEquals("[\"t-over\"]", idsOf(WidgetLogic.filterTasks(s, "list:work", TODAY, false)));
        assertEquals("[\"t-done\"]", idsOf(WidgetLogic.filterTasks(s, "completed", TODAY, false)));
        assertEquals("[\"t-over\",\"t-today\",\"t-future\",\"t-nodate\"]", idsOf(WidgetLogic.filterTasks(s, "all", TODAY, false)));

        // One day later the same lists roll over without a new snapshot.
        String next = "2026-06-11";
        assertEquals("[\"t-over\",\"t-today\"]", idsOf(WidgetLogic.filterTasks(s, "overdue", next, false)));
        assertEquals("[]", idsOf(WidgetLogic.filterTasks(s, "next7", next, true)));
    }

    @Test
    public void smartFilterUsesNextIdsWhenDayRolledOver() throws Exception {
        JSONObject s = snapshot();
        // Toggle once: active filter loses t-today, completed filter gains it.
        WidgetLogic.applyTaskToggle(s, "t-today", new Date());
        assertEquals("[]", idsOf(WidgetLogic.filterTasks(s, "filter:f-active", TODAY, false)));
        assertEquals("[\"t-today\"]", idsOf(WidgetLogic.filterTasks(s, "filter:f-done", TODAY, false)));
        assertEquals("[\"t-today\"]", idsOf(WidgetLogic.filterTasks(s, "filter:f-done", TOMORROW, true)));
    }

    @Test
    public void labelsAndTargetsResolveListsAndFilters() throws Exception {
        JSONObject s = snapshot();
        assertEquals("Inbox", WidgetLogic.filterLabel(s, "list:inbox"));
        assertEquals("Finished", WidgetLogic.filterLabel(s, "filter:f-done"));
        assertEquals("Next 7 days", WidgetLogic.filterLabel(s, "next7"));
        assertEquals("Tasks", WidgetLogic.filterLabel(s, "list:gone"));
        assertTrue(WidgetLogic.hasFilterTarget(s, "list:inbox"));
        assertTrue(WidgetLogic.hasFilterTarget(s, "filter:f-done"));
        assertTrue(WidgetLogic.hasFilterTarget(s, "completed"));
        assertFalse(WidgetLogic.hasFilterTarget(s, "list:gone"));
        assertFalse(WidgetLogic.hasFilterTarget(s, "filter:gone"));
    }

    @Test
    public void pendingTimeFormatsRawTimeAndOverdueText() throws Exception {
        JSONObject t = task("x", "X", "inbox", TODAY, "14:00", "none", false);
        assertEquals("2:00 PM", WidgetLogic.pendingTime(t, TODAY, false));
        assertEquals("2:00 PM", WidgetLogic.pendingTime(t, TOMORROW, false));
        assertEquals("Overdue · 2:00 PM", WidgetLogic.pendingTime(t, TOMORROW, true));
        JSONObject noTime = task("w", "W", "inbox", TODAY, "", "none", false);
        assertEquals("No time", WidgetLogic.pendingTime(noTime, TODAY, false));
        assertEquals("Overdue", WidgetLogic.pendingTime(noTime, TOMORROW, false));
        assertEquals("Overdue", WidgetLogic.pendingTime(noTime, TOMORROW, true));
        JSONObject noDate = task("y", "Y", "inbox", "", "", "none", false);
        assertEquals("No date", WidgetLogic.pendingTime(noDate, TODAY, false));
        assertEquals("No time", WidgetLogic.pendingTime(task("z", "Z", "inbox", TODAY, "", "none", false), TODAY, false));
    }

    @Test
    public void timelineFilterKeepsOneKindAndLabelsIt() throws Exception {
        JSONArray items = new JSONArray();
        items.put(new JSONObject().put("id", "1").put("kind", "task"));
        items.put(new JSONObject().put("id", "2").put("kind", "event"));
        items.put(new JSONObject().put("id", "3").put("kind", "task"));
        assertEquals(3, WidgetLogic.filterTimeline(items, "all").length());
        assertEquals(2, WidgetLogic.filterTimeline(items, "task").length());
        assertEquals(0, WidgetLogic.filterTimeline(items, "habit").length());
        assertEquals("Tasks today", WidgetLogic.timelineLabel("task"));
        assertEquals("Today's timeline", WidgetLogic.timelineLabel("all"));
    }

    private static String idsOf(List<JSONObject> tasks) {
        JSONArray out = new JSONArray();
        for (JSONObject t : tasks) out.put(t.optString("id"));
        return out.toString();
    }
}
