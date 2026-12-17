export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      api_cache: {
        Row: {
          cache_key: string
          fetched_at: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          fetched_at?: string
          payload: NonNullable<Json>
        }
        Update: {
          cache_key?: string
          fetched_at?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      chants: {
        Row: {
          author_name: string
          created_at: string
          embedding: string | null
          fixture_id: string | null
          fpl_player_id: number | null
          id: string
          idea: string
          lines: NonNullable<Json>
          mood: string
          outlet_id: string | null
          player_is_current: boolean
          player_name: string
          sing_moment: string
          tune: string
          vote_count: number
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          created_at?: string
          embedding?: string | null
          fixture_id?: string | null
          fpl_player_id?: number | null
          id?: string
          idea?: string
          lines?: NonNullable<Json>
          mood?: string
          outlet_id?: string | null
          player_is_current?: boolean
          player_name: string
          sing_moment?: string
          tune: string
          vote_count?: number
        }
        Update: {
          author_name?: string
          created_at?: string
          embedding?: string | null
          fixture_id?: string | null
          fpl_player_id?: number | null
          id?: string
          idea?: string
          lines?: NonNullable<Json>
          mood?: string
          outlet_id?: string | null
          player_is_current?: boolean
          player_name?: string
          sing_moment?: string
          tune?: string
          vote_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "chants_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "fixtures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chants_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      classics: {
        Row: {
          created_at: string
          embedding: string | null
          id: string
          is_placeholder: boolean
          lines: NonNullable<Json>
          note: string | null
          sort_order: number
          title: string
          tune: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          embedding?: string | null
          id?: string
          is_placeholder?: boolean
          lines?: NonNullable<Json>
          note?: string | null
          sort_order?: number
          title: string
          tune?: string
        }
        Update: {
          created_at?: string
          embedding?: string | null
          id?: string
          is_placeholder?: boolean
          lines?: NonNullable<Json>
          note?: string | null
          sort_order?: number
          title?: string
          tune?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          chant_id: string | null
          created_at: string
          device_id: string | null
          event_type: string
          fixture_id: string | null
          id: string
          match_minute: number | null
          outlet_id: string | null
          player_name: string | null
          stand: string | null
        }
        ComputedFields: never
        Insert: {
          chant_id?: string | null
          created_at?: string
          device_id?: string | null
          event_type: string
          fixture_id?: string | null
          id?: string
          match_minute?: number | null
          outlet_id?: string | null
          player_name?: string | null
          stand?: string | null
        }
        Update: {
          chant_id?: string | null
          created_at?: string
          device_id?: string | null
          event_type?: string
          fixture_id?: string | null
          id?: string
          match_minute?: number | null
          outlet_id?: string | null
          player_name?: string | null
          stand?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_chant_id_fkey"
            columns: ["chant_id"]
            isOneToOne: false
            referencedRelation: "chants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "fixtures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      fixtures: {
        Row: {
          created_at: string
          external_key: string
          gameweek: number | null
          id: string
          is_home: boolean
          kickoff_at: string | null
          opponent_name: string
          opponent_short: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_key: string
          gameweek?: number | null
          id?: string
          is_home?: boolean
          kickoff_at?: string | null
          opponent_name: string
          opponent_short?: string | null
          source?: string
        }
        Update: {
          created_at?: string
          external_key?: string
          gameweek?: number | null
          id?: string
          is_home?: boolean
          kickoff_at?: string | null
          opponent_name?: string
          opponent_short?: string | null
          source?: string
        }
        Relationships: []
      }
      outlets: {
        Row: {
          created_at: string
          id: string
          is_demo: boolean
          logo_url: string | null
          name: string
          primary_color: string | null
          prize_text: string | null
          round_name: string | null
          secondary_color: string | null
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
          logo_url?: string | null
          name: string
          primary_color?: string | null
          prize_text?: string | null
          round_name?: string | null
          secondary_color?: string | null
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
          logo_url?: string | null
          name?: string
          primary_color?: string | null
          prize_text?: string | null
          round_name?: string | null
          secondary_color?: string | null
          slug?: string
        }
        Relationships: []
      }
      votes: {
        Row: {
          chant_id: string
          created_at: string
          device_id: string
          fixture_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          chant_id: string
          created_at?: string
          device_id: string
          fixture_id?: string | null
          id?: string
        }
        Update: {
          chant_id?: string
          created_at?: string
          device_id?: string
          fixture_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "votes_chant_id_fkey"
            columns: ["chant_id"]
            isOneToOne: false
            referencedRelation: "chants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votes_fixture_id_fkey"
            columns: ["fixture_id"]
            isOneToOne: false
            referencedRelation: "fixtures"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      match_similar_songs: {
        Args: {
          match_count: number
          match_threshold: number
          query_embedding: string
        }
        Returns: {
          id: string
          kind: string
          lines: Json
          similarity: number
          title: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
