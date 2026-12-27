"use client"

import * as React from "react"
import { Card, CardContent } from "@/components/ui/card"
import { valueProps } from "@/lib/landing-content"
import { Brain, Grid3x3, Trophy } from "lucide-react"
import { motion } from "framer-motion"

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Brain,
  Grid3x3,
  Trophy,
}

export function ValueProps() {
  return (
    <section id="features" className="py-20 px-6 bg-slate-950">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
            Kenapa Mandarin Journey?
          </h2>
          <p className="text-slate-400 text-lg max-w-2xl mx-auto">
            Platform belajar Mandarin yang dirancang untuk konsistensi dan hasil maksimal
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6">
          {valueProps.map((prop, index) => {
            const Icon = iconMap[prop.icon]
            return (
              <motion.div
                key={prop.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: index * 0.1 }}
              >
                <Card className="h-full bg-slate-900/50 border-slate-800 hover:border-primary/50 transition-colors">
                  <CardContent className="p-6">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
                      {Icon && <Icon className="h-6 w-6 text-primary" />}
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-3">{prop.title}</h3>
                    <p className="text-slate-400 leading-relaxed">{prop.description}</p>
                  </CardContent>
                </Card>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
