"""
Tiaret OS - Real Neural LLM Fine-Tuning Script (QLoRA 4-bit)
Base Model: Qwen/Qwen2.5-3B-Instruct (real multilingual/Arabic neural LLM)
Alternative for low VRAM: Qwen/Qwen2.5-1.5B-Instruct
Runs on Google Colab (free T4 GPU) or any cloud GPU server (~2-5 GB storage).
"""
import argparse
import os
import torch
from datasets import load_dataset
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from trl import SFTTrainer, SFTConfig


def main():
    parser = argparse.ArgumentParser(description="Fine-tune Qwen2.5 for Tiaret Vocational Training")
    parser.add_argument("--model", default="Qwen/Qwen2.5-1.5B-Instruct", help="HuggingFace model ID")
    parser.add_argument("--dataset", default="dataset_tiaret_sft.jsonl", help="Path to SFT JSONL dataset")
    parser.add_argument("--output", default="./tiaret_qwen_lora", help="Output LoRA adapter directory")
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=2)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--max-seq-len", type=int, default=768)
    args = parser.parse_args()

    print(f"[1/4] Loading tokenizer & dataset: {args.model}")
    tokenizer = AutoTokenizer.from_pretrained(args.model, trust_remote_code=False)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    ds = load_dataset("json", data_files=args.dataset, split="train")
    print(f"Loaded {len(ds)} real Tiaret training examples.")

    def format_chat(example):
        return {"text": tokenizer.apply_chat_template(example["messages"], tokenize=False)}

    ds = ds.map(format_chat, remove_columns=ds.column_names)

    print("[2/4] Loading 4-bit quantized base model (QLoRA)")
    bnb_config = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_compute_dtype=torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16,
        bnb_4bit_use_double_quant=True,
    )
    model = AutoModelForCausalLM.from_pretrained(
        args.model,
        quantization_config=bnb_config,
        device_map="auto",
        trust_remote_code=False,
    )
    model = prepare_model_for_kbit_training(model)

    lora_config = LoraConfig(
        r=16,
        lora_alpha=32,
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
    )
    model = get_peft_model(model, lora_config)
    model.print_trainable_parameters()

    print("[3/4] Starting real neural LoRA fine-tuning...")
    os.makedirs(args.output, exist_ok=True)
    training_args = SFTConfig(
        output_dir=args.output,
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        gradient_accumulation_steps=4,
        learning_rate=args.lr,
        fp16=not torch.cuda.is_bf16_supported(),
        bf16=torch.cuda.is_bf16_supported(),
        logging_steps=10,
        save_strategy="epoch",
        optim="paged_adamw_8bit",
        max_length=args.max_seq_len,
        dataset_text_field="text",
        report_to="none",
    )
    trainer = SFTTrainer(
        model=model,
        processing_class=tokenizer,
        train_dataset=ds,
        args=training_args,
    )
    trainer.train()

    print(f"[4/4] Saving LoRA adapter to {args.output}")
    trainer.model.save_pretrained(args.output)
    tokenizer.save_pretrained(args.output)
    print("DONE. Adapter is ready for inference or merging!")


if __name__ == "__main__":
    main()
