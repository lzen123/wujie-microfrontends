<template>
    <div class="analysis-display">
        <main class="major-container">
            <header class="title-block">
                <div class="title-content">
                    <h1 class="main-title">Analysis &amp; Metrics 分析与指标</h1>
                    <p class="sub-title">Pipeline performance and execution statistics</p>
                    <p class="sub-title zh">管道性能与执行统计 · 静态演示数据</p>
                </div>
                <div class="title-actions">
                    <button
                        class="icon-button"
                        type="button"
                        title="Refresh"
                        aria-label="Refresh charts"
                        @click="renderCharts"
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M20 7v5h-5M4 17v-5h5" />
                            <path d="M5.6 9a7 7 0 0 1 11.9-2L20 12M4 12l2.5 5a7 7 0 0 0 11.9-2" />
                        </svg>
                    </button>
                    <button
                        class="icon-button"
                        type="button"
                        :title="fullscreenLabel"
                        :aria-label="fullscreenLabel"
                        @click="toggleFullscreen"
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path
                                v-if="!isFullscreen"
                                d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"
                            />
                            <path
                                v-else
                                d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3"
                            />
                        </svg>
                    </button>
                    <button
                        v-if="hasHostNavigation"
                        class="back-button"
                        type="button"
                        @click="backToHome"
                    >
                        返回首页
                    </button>
                </div>
            </header>

            <p v-if="fullscreenError" class="fullscreen-error" role="status">
                Full-screen mode is unavailable in this browser.
            </p>

            <section class="stat-cards" aria-label="Execution summary">
                <article
                    v-for="card in summaryCards"
                    :key="card.key"
                    class="stat-card"
                    :style="{ borderLeft: `4px solid ${card.color}` }"
                >
                    <p class="stat-card-value" :style="{ color: card.color }">{{ card.value }}</p>
                    <p class="stat-card-label">{{ card.label }}</p>
                </article>
            </section>

            <section class="charts-row" aria-label="Execution charts">
                <article class="chart-block">
                    <h2 class="chart-title">Task Status Distribution</h2>
                    <div class="chart-container">
                        <canvas ref="pieCanvas" aria-label="Task status distribution chart"></canvas>
                    </div>
                </article>

                <article class="chart-block">
                    <h2 class="chart-title">Executor Type</h2>
                    <div class="chart-container">
                        <canvas ref="barCanvas" aria-label="Executor type chart"></canvas>
                    </div>
                </article>
            </section>

            <section class="recent-block">
                <h2 class="chart-title">Recent Executions</h2>
                <div class="execution-list">
                    <div v-if="!executions.length" class="empty-state">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 11v5m0-8h.01" />
                        </svg>
                        <p>No executions yet</p>
                    </div>
                    <div v-for="execution in executions" :key="execution.taskId" class="exec-row">
                        <span
                            class="exec-status-dot"
                            :style="{ backgroundColor: statusColors[execution.status] }"
                            aria-hidden="true"
                        ></span>
                        <div class="exec-info">
                            <p class="exec-id" :title="execution.taskId">{{ execution.taskId }}</p>
                            <p class="exec-pipeline">{{ execution.pipeline }}</p>
                        </div>
                        <span
                            class="exec-badge"
                            :style="{
                                backgroundColor: statusBackgrounds[execution.status],
                                color: statusColors[execution.status]
                            }"
                        >
                            {{ execution.status }}
                        </span>
                        <time class="exec-time">{{ execution.time }}</time>
                    </div>
                </div>
            </section>
        </main>
    </div>
</template>

<script>
import {
    Chart,
    DoughnutController,
    BarController,
    ArcElement,
    BarElement,
    CategoryScale,
    LinearScale,
    Tooltip,
    Legend
} from 'chart.js'

Chart.register(
    DoughnutController,
    BarController,
    ArcElement,
    BarElement,
    CategoryScale,
    LinearScale,
    Tooltip,
    Legend
)

const STATUS_COLORS = {
    success: 'rgba(52, 199, 89, 1)',
    running: 'rgba(0, 122, 255, 1)',
    failed: 'rgba(255, 59, 48, 1)',
    pending: 'rgba(255, 159, 10, 1)',
    cancelled: 'rgba(142, 142, 147, 1)'
}

const STATUS_BACKGROUNDS = {
    success: 'rgba(52, 199, 89, 0.12)',
    running: 'rgba(0, 122, 255, 0.12)',
    failed: 'rgba(255, 59, 48, 0.12)',
    pending: 'rgba(255, 159, 10, 0.12)',
    cancelled: 'rgba(142, 142, 147, 0.12)'
}

const STATIC_DATA = {
    summary: [
        { key: 'total', label: '总共', value: 0, color: 'rgba(69, 98, 213, 1)' },
        { key: 'success', label: 'Success 成功', value: 0, color: STATUS_COLORS.success },
        { key: 'running', label: '运行中', value: 0, color: STATUS_COLORS.running },
        { key: 'failed', label: 'Failed 失败', value: 0, color: STATUS_COLORS.failed }
    ],
    statusLabels: ['Success', 'Running', 'Failed', 'Pending', 'Cancelled'],
    statusValues: [0, 0, 0, 0, 0],
    executorLabels: ['Pipeline', 'Operator'],
    executorValues: [0, 0],
    executions: []
}

const STATUS_ORDER = ['success', 'running', 'failed', 'pending', 'cancelled']

export default {
    name: 'AnalysisDisplay',
    data() {
        return {
            summaryCards: STATIC_DATA.summary,
            executions: STATIC_DATA.executions,
            statusColors: STATUS_COLORS,
            statusBackgrounds: STATUS_BACKGROUNDS,
            pieChart: null,
            barChart: null,
            isFullscreen: false,
            fullscreenError: false
        }
    },
    computed: {
        fullscreenLabel() {
            return this.isFullscreen ? 'Exit full screen' : 'Enter full screen'
        },
        hasHostNavigation() {
            return typeof window.$wujie?.props?.navigate === 'function'
        }
    },
    mounted() {
        this.$nextTick(() => this.renderCharts())
        document.addEventListener('fullscreenchange', this.onFullscreenChange)
    },
    beforeUnmount() {
        document.removeEventListener('fullscreenchange', this.onFullscreenChange)
        this.pieChart?.destroy()
        this.barChart?.destroy()
    },
    methods: {
        async toggleFullscreen() {
            this.fullscreenError = false
            try {
                if (document.fullscreenElement) {
                    await document.exitFullscreen()
                } else if (document.documentElement.requestFullscreen) {
                    await document.documentElement.requestFullscreen()
                } else {
                    this.fullscreenError = true
                }
            } catch {
                this.fullscreenError = true
            }
        },
        onFullscreenChange() {
            this.isFullscreen = Boolean(document.fullscreenElement)
        },
        backToHome() {
            window.$wujie?.props?.navigate?.('/')
        },
        renderCharts() {
            this.pieChart?.destroy()
            this.barChart?.destroy()

            if (this.$refs.pieCanvas && STATIC_DATA.statusValues.some(value => value > 0)) {
                this.pieChart = new Chart(this.$refs.pieCanvas, {
                    type: 'doughnut',
                    data: {
                        labels: STATIC_DATA.statusLabels,
                        datasets: [{
                            data: STATIC_DATA.statusValues,
                            backgroundColor: STATUS_ORDER.map(status => STATUS_COLORS[status]),
                            borderWidth: 2,
                            borderColor: '#ffffff'
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: '60%',
                        plugins: {
                            legend: {
                                display: true,
                                position: 'right',
                                labels: {
                                    color: 'rgba(45, 45, 45, 0.75)',
                                    boxWidth: 12,
                                    padding: 12,
                                    font: { size: 12 }
                                }
                            },
                            tooltip: {
                                callbacks: {
                                    label: context => ` ${context.label}: ${context.parsed}`
                                }
                            }
                        }
                    }
                })
            }

            if (this.$refs.barCanvas && STATIC_DATA.executorValues.some(value => value > 0)) {
                this.barChart = new Chart(this.$refs.barCanvas, {
                    type: 'bar',
                    data: {
                        labels: STATIC_DATA.executorLabels,
                        datasets: [{
                            data: STATIC_DATA.executorValues,
                            backgroundColor: [
                                'rgba(69, 98, 213, 0.62)',
                                'rgba(0, 154, 168, 0.62)'
                            ],
                            borderRadius: 6,
                            maxBarThickness: 48
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: context => ` Count: ${context.parsed.y}`
                                }
                            }
                        },
                        scales: {
                            x: {
                                grid: { display: false },
                                ticks: { color: 'rgba(45, 45, 45, 0.7)' }
                            },
                            y: {
                                beginAtZero: true,
                                grid: { color: 'rgba(120, 120, 120, 0.1)' },
                                ticks: { color: 'rgba(45, 45, 45, 0.7)', precision: 0 }
                            }
                        }
                    }
                })
            }
        }
    }
}
</script>

<style lang="scss" scoped>
.analysis-display {
    position: absolute;
    inset: 0;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: #fafafa;
    color: #242424;
}

.major-container {
    width: 100%;
    min-height: 100%;
    margin: 0 auto;
    padding: clamp(18px, 2.2vh, 56px) clamp(24px, 2.5vw, 96px);
}

.title-block {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: clamp(14px, 1.4vh, 32px);
    margin-bottom: clamp(12px, 2vh, 40px);
    padding-bottom: clamp(12px, 1.8vh, 36px);
    border-bottom: 1px solid rgba(200, 200, 200, 0.2);
}

.title-content {
    min-width: 0;
}

.main-title {
    margin: 0 0 5px;
    color: rgba(0, 0, 0, 0.85);
    font-size: clamp(25px, 3vh, 60px);
    font-weight: 700;
}

.sub-title {
    margin: 0;
    color: rgba(120, 120, 120, 1);
    font-size: clamp(13px, 1.3vh, 24px);
    line-height: 1.65;

    &.zh {
        margin-top: 2px;
    }
}

.title-actions {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    gap: clamp(8px, 0.8vw, 20px);
}

.icon-button,
.back-button {
    display: inline-flex;
    height: clamp(36px, 4vh, 76px);
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(180, 180, 180, 0.28);
    border-radius: 6px;
    background: #fff;
    color: rgba(80, 80, 80, 0.8);
    cursor: pointer;

    &:hover {
        border-color: rgba(69, 98, 213, 0.5);
        color: rgba(69, 98, 213, 1);
    }
}

.icon-button {
    width: clamp(36px, 4vh, 76px);
    padding: 0;

    svg {
        width: clamp(16px, 1.5vh, 28px);
        height: clamp(16px, 1.5vh, 28px);
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 1.8;
    }
}

.back-button {
    padding: 0 clamp(11px, 1vw, 28px);
    font-size: clamp(12px, 1.25vh, 24px);
}

.fullscreen-error {
    margin: clamp(-12px, -1.2vh, -20px) 0 clamp(12px, 1.5vh, 30px);
    color: #c62828;
    font-size: clamp(13px, 1.3vh, 24px);
    text-align: right;
}

.stat-cards {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: clamp(10px, 1.3vw, 32px);
    margin-bottom: clamp(12px, 1.8vh, 36px);
}

.stat-card {
    min-height: clamp(76px, 10vh, 190px);
    padding: clamp(13px, 1.6vh, 34px) clamp(14px, 1vw, 36px);
    border-left: clamp(3px, 0.3vw, 8px) solid;
    border-radius: clamp(8px, 0.8vw, 18px);
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}

.stat-card-value {
    margin: 0 0 clamp(6px, 0.7vh, 14px);
    font-size: clamp(28px, 4vh, 80px);
    font-weight: 700;
    line-height: 1;
}

.stat-card-label {
    margin: 0;
    color: rgba(0, 0, 0, 0.48);
    font-size: clamp(13px, 1.4vh, 28px);
}

.charts-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(10px, 1.3vw, 32px);
    margin-bottom: clamp(12px, 1.8vh, 36px);
}

.chart-block,
.execution-list {
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}

.chart-block {
    min-width: 0;
    padding: clamp(14px, 1.7vh, 40px);
}

.chart-title {
    margin: 0 0 clamp(8px, 1.1vh, 24px);
    color: rgba(0, 0, 0, 0.72);
    font-size: clamp(14px, 1.6vh, 30px);
    font-weight: 600;
}

.chart-container {
    position: relative;
    width: 100%;
    height: clamp(220px, 38vh, 820px);
}

.recent-block > .chart-title {
    margin-bottom: clamp(8px, 1vh, 22px);
}

.execution-list {
    min-height: clamp(90px, 12vh, 280px);
    overflow: hidden;
}

.empty-state {
    display: flex;
    min-height: inherit;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(8px, 1vh, 20px);
    color: rgba(120, 120, 120, 0.58);

    svg {
        width: clamp(18px, 2vh, 36px);
        height: clamp(18px, 2vh, 36px);
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 1.5;
    }

    p {
        margin: 0;
        font-size: clamp(13px, 1.4vh, 26px);
    }
}

.exec-row {
    display: flex;
    min-height: clamp(52px, 6vh, 112px);
    align-items: center;
    gap: clamp(8px, 0.8vw, 20px);
    padding: clamp(9px, 1.1vh, 24px) clamp(12px, 1.2vw, 32px);
    border-bottom: 1px solid rgba(0, 0, 0, 0.05);

    &:last-child {
        border-bottom: 0;
    }
}

.exec-status-dot {
    width: clamp(8px, 0.65vw, 16px);
    height: clamp(8px, 0.65vw, 16px);
    flex-shrink: 0;
    border-radius: 50%;
}

.exec-info {
    flex: 1;
    min-width: 0;
}

.exec-id,
.exec-pipeline {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.exec-id {
    margin: 0;
    color: rgba(0, 0, 0, 0.8);
    font-family: monospace;
    font-size: clamp(12px, 1.2vh, 23px);
    font-weight: 600;
}

.exec-pipeline {
    margin: clamp(3px, 0.5vh, 10px) 0 0;
    color: rgba(0, 0, 0, 0.45);
    font-size: clamp(11px, 1.1vh, 21px);
}

.exec-badge {
    flex-shrink: 0;
    padding: clamp(3px, 0.5vh, 10px) clamp(8px, 0.8vw, 20px);
    border-radius: clamp(10px, 1vw, 22px);
    font-size: clamp(11px, 1.1vh, 21px);
    font-weight: 600;
    white-space: nowrap;
}

.exec-time {
    flex-shrink: 0;
    color: rgba(0, 0, 0, 0.42);
    font-size: clamp(11px, 1.1vh, 21px);
    white-space: nowrap;
}

@media (max-width: 900px) {
    .charts-row {
        grid-template-columns: 1fr;
    }

    .chart-container {
        height: clamp(220px, 38vh, 520px);
    }
}

@media (max-width: 700px) {
    .title-block {
        flex-direction: column;
        gap: 12px;
    }

    .stat-cards {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
    }

    .stat-card {
        min-height: 76px;
        padding: 13px 14px;
    }

    .stat-card-value {
        font-size: 28px;
    }

    .exec-time {
        display: none;
    }
}
</style>
